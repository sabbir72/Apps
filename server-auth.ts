import {
  createHash,
  randomBytes,
  randomUUID,
  scrypt,
  timingSafeEqual,
} from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Collection, Db, Document } from 'mongodb';
import { getMongoDb } from './server-db.ts';

const SESSION_COOKIE = 'takalog_session';
const SESSION_DURATION_MS = 30 * 24 * 60 * 60 * 1000;
const SESSION_DURATION_SECONDS = SESSION_DURATION_MS / 1000;
const PASSWORD_RESET_DURATION_MS = 20 * 60 * 1000;
const PASSWORD_RESET_COOLDOWN_MS = 60 * 1000;
const PASSWORD_HASH_LENGTH = 64;

export interface AuthenticatedUser {
  id: string;
  email: string;
}

interface UserRecord extends Document {
  _id: string;
  id: string;
  email: string;
  passwordHash: string;
  createdAt: string;
  resetEmailSentAt?: Date;
}

interface SessionRecord extends Document {
  _id: string;
  tokenHash: string;
  userId: string;
  userEmail: string;
  expiresAt: Date;
  createdAt: string;
}

interface PasswordResetRecord extends Document {
  _id: string;
  email: string;
  userId: string;
  expiresAt: Date;
  createdAt: string;
}

interface AuthRequest extends IncomingMessage {
  body?: unknown;
}

interface AuthResponse extends ServerResponse {
  status(code: number): AuthResponse;
  json(body: unknown): void;
}

interface AuthRequestBody {
  email?: unknown;
  password?: unknown;
  token?: unknown;
}

function derivePassword(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, PASSWORD_HASH_LENGTH, (error, derivedKey) => {
      if (error) reject(error);
      else resolve(derivedKey);
    });
  });
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function normalizeEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return email;
}

function readCookie(request: IncomingMessage, name: string): string | null {
  const cookieHeader = request.headers.cookie;
  if (!cookieHeader) return null;

  for (const part of cookieHeader.split(';')) {
    const separator = part.indexOf('=');
    if (separator === -1) continue;
    if (part.slice(0, separator).trim() === name) {
      return part.slice(separator + 1).trim() || null;
    }
  }
  return null;
}

function cookieValue(token: string, maxAge: number): string {
  const secure = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
  return `${SESSION_COOKIE}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
}

function getClientHost(request: IncomingMessage): string | null {
  const forwardedHost = request.headers['x-forwarded-host'];
  const host = Array.isArray(forwardedHost) ? forwardedHost[0] : forwardedHost;
  return (host || request.headers.host || '').split(',')[0].trim().toLowerCase() || null;
}

function hasSameOrigin(request: IncomingMessage): boolean {
  const originHeader = request.headers.origin;
  if (!originHeader) return true;
  const clientHost = getClientHost(request);
  if (!clientHost) return false;
  try {
    return new URL(originHeader).host.toLowerCase() === clientHost;
  } catch {
    return false;
  }
}

function getAuthCollections(db: Db): {
  users: Collection<UserRecord>;
  sessions: Collection<SessionRecord>;
  passwordResets: Collection<PasswordResetRecord>;
} {
  return {
    users: db.collection<UserRecord>('users'),
    sessions: db.collection<SessionRecord>('sessions'),
    passwordResets: db.collection<PasswordResetRecord>('password_resets'),
  };
}

async function createPasswordHash(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await derivePassword(password, salt);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

function getAppBaseUrl(request: IncomingMessage): string | null {
  const configuredUrl = process.env.AUTH_APP_URL || process.env.APP_URL;
  if (configuredUrl) {
    try {
      return new URL(configuredUrl).origin;
    } catch {
      return null;
    }
  }

  const origin = request.headers.origin;
  if (origin) {
    try {
      return new URL(origin).origin;
    } catch {
      return null;
    }
  }

  const host = getClientHost(request);
  if (!host) return null;
  const forwardedProto = request.headers['x-forwarded-proto'];
  const protocol = Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto;
  return `${protocol || (process.env.VERCEL ? 'https' : 'http')}://${host}`;
}

function parseSender(value: string): { email: string; name?: string } | null {
  const formatted = value.match(/^\s*(.*?)\s*<([^<>]+)>\s*$/);
  const email = (formatted ? formatted[2] : value).trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  const name = formatted?.[1].trim();
  return name ? { email, name } : { email };
}

async function sendPasswordResetEmail(email: string, resetUrl: string): Promise<void> {
  const senderValue = process.env.AUTH_FROM_EMAIL;
  const sender = senderValue ? parseSender(senderValue) : null;
  if (!sender) throw new Error('A valid AUTH_FROM_EMAIL is required');

  const escapedUrl = resetUrl.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  const htmlContent = `<p>আপনার TakaLog পাসওয়ার্ড reset করতে নিচের link ব্যবহার করুন। Linkটি ২০ মিনিটের মধ্যে একবার ব্যবহার করা যাবে।</p><p><a href="${escapedUrl}">পাসওয়ার্ড reset করুন</a></p><p>আপনি request না করলে এই email উপেক্ষা করুন।</p>`;
  const brevoApiKey = process.env.BREVO_API_KEY;
  const resendApiKey = process.env.RESEND_API_KEY;

  const response = brevoApiKey
    ? await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'api-key': brevoApiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sender,
          to: [{ email }],
          subject: 'Reset your TakaLog password',
          htmlContent,
        }),
      })
    : resendApiKey
    ? await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: senderValue,
          to: [email],
          subject: 'Reset your TakaLog password',
          html: htmlContent,
        }),
      })
    : null;

  if (!response) throw new Error('Configure BREVO_API_KEY or RESEND_API_KEY');
  if (!response.ok) throw new Error('Password reset email delivery failed');
}

async function parseRequestBody(request: AuthRequest): Promise<AuthRequestBody | null> {
  if (request.body !== undefined) {
    if (typeof request.body === 'string') {
      try {
        return JSON.parse(request.body) as AuthRequestBody;
      } catch {
        return null;
      }
    }
    if (request.body && typeof request.body === 'object' && !Array.isArray(request.body)) {
      return request.body as AuthRequestBody;
    }
    return null;
  }

  const chunks: Buffer[] = [];
  let length = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    length += buffer.length;
    if (length > 16_384) return null;
    chunks.push(buffer);
  }

  try {
    const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString('utf-8'));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as AuthRequestBody)
      : null;
  } catch {
    return null;
  }
}

async function createSession(
  db: Db,
  user: AuthenticatedUser,
  response: AuthResponse
): Promise<void> {
  const { sessions } = getAuthCollections(db);
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);
  const tokenHash = hashToken(token);
  await sessions.insertOne({
    _id: tokenHash,
    tokenHash,
    userId: user.id,
    userEmail: user.email,
    expiresAt,
    createdAt: new Date().toISOString(),
  });
  response.setHeader('Set-Cookie', cookieValue(token, SESSION_DURATION_SECONDS));
}

async function handleRegister(
  db: Db,
  request: AuthRequest,
  response: AuthResponse
): Promise<void> {
  const body = await parseRequestBody(request);
  const email = normalizeEmail(body?.email);
  const password = body?.password;
  if (!email || typeof password !== 'string' || password.length < 12 || password.length > 128) {
    response.status(400).json({
      error: 'সঠিক ইমেইল দিন এবং পাসওয়ার্ড ১২ থেকে ১২৮ অক্ষরের মধ্যে রাখুন।',
    });
    return;
  }

  const { users } = getAuthCollections(db);
  const existing = await users.findOne({ _id: email }, { projection: { _id: 1 } });
  if (existing) {
    response.status(409).json({ error: 'এই ইমেইলে অ্যাকাউন্ট আছে। লগইন করুন।' });
    return;
  }

  const passwordHash = await createPasswordHash(password);
  const user: AuthenticatedUser = { id: randomUUID(), email };
  try {
    await users.insertOne({
      _id: email,
      ...user,
      passwordHash,
      createdAt: new Date().toISOString(),
    });
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 11000) {
      response.status(409).json({ error: 'এই ইমেইলে অ্যাকাউন্ট আছে। লগইন করুন।' });
      return;
    }
    throw error;
  }

  await createSession(db, user, response);
  response.status(201).json({ user });
}

async function handleForgotPassword(
  db: Db,
  request: AuthRequest,
  response: AuthResponse
): Promise<void> {
  if ((!process.env.BREVO_API_KEY && !process.env.RESEND_API_KEY) || !process.env.AUTH_FROM_EMAIL) {
    response.status(503).json({ error: 'পাসওয়ার্ড রিসেট email service এখনো সেটআপ করা হয়নি।' });
    return;
  }

  const baseUrl = getAppBaseUrl(request);
  if (!baseUrl) {
    response.status(503).json({ error: 'পাসওয়ার্ড রিসেট email service এখনো সেটআপ করা হয়নি।' });
    return;
  }

  const body = await parseRequestBody(request);
  const email = normalizeEmail(body?.email);
  if (!email) {
    response.status(400).json({ error: 'সঠিক email address দিন।' });
    return;
  }

  const { users, passwordResets } = getAuthCollections(db);
  const user = await users.findOne({ _id: email }, { projection: { _id: 1, id: 1 } });
  if (!user) {
    response.status(200).json({
      message: 'এই email-এ account থাকলে password reset link পাঠানো হবে।',
    });
    return;
  }

  const sentAt = new Date();
  const cutoff = new Date(sentAt.getTime() - PASSWORD_RESET_COOLDOWN_MS);
  const reserved = await users.updateOne(
    {
      _id: email,
      $or: [
        { resetEmailSentAt: { $exists: false } },
        { resetEmailSentAt: { $lte: cutoff } },
      ],
    },
    { $set: { resetEmailSentAt: sentAt } }
  );
  if (reserved.matchedCount !== 1) {
    response.status(200).json({
      message: 'এই email-এ account থাকলে password reset link পাঠানো হবে।',
    });
    return;
  }

  const token = randomBytes(32).toString('base64url');
  const tokenHash = hashToken(token);
  await passwordResets.insertOne({
    _id: tokenHash,
    email,
    userId: user.id,
    expiresAt: new Date(Date.now() + PASSWORD_RESET_DURATION_MS),
    createdAt: new Date().toISOString(),
  });

  try {
    const resetUrl = new URL('/', baseUrl);
    resetUrl.hash = new URLSearchParams({ reset: token }).toString();
    await sendPasswordResetEmail(email, resetUrl.toString());
  } catch {
    await passwordResets.deleteOne({ _id: tokenHash });
    await users.updateOne({ _id: email, resetEmailSentAt: sentAt }, { $unset: { resetEmailSentAt: '' } });
    response.status(503).json({ error: 'Reset email পাঠানো যায়নি। কিছুক্ষণ পরে আবার চেষ্টা করুন।' });
    return;
  }

  response.status(200).json({
    message: 'এই email-এ account থাকলে password reset link পাঠানো হবে।',
  });
}

async function handleResetPassword(
  db: Db,
  request: AuthRequest,
  response: AuthResponse
): Promise<void> {
  const body = await parseRequestBody(request);
  const token = body?.token;
  const password = body?.password;
  if (
    typeof token !== 'string' ||
    token.length < 32 ||
    token.length > 128 ||
    typeof password !== 'string' ||
    password.length < 12 ||
    password.length > 128
  ) {
    response.status(400).json({ error: 'Reset link সঠিক নয় অথবা password ১২ থেকে ১২৮ অক্ষরের মধ্যে নয়।' });
    return;
  }

  const { users, sessions, passwordResets } = getAuthCollections(db);
  const reset = await passwordResets.findOneAndDelete({
    _id: hashToken(token),
    expiresAt: { $gt: new Date() },
  });
  if (!reset) {
    response.status(400).json({ error: 'Reset link মেয়াদোত্তীর্ণ বা আগে ব্যবহার করা হয়েছে। নতুন link নিন।' });
    return;
  }

  const update = await users.updateOne(
    { _id: reset.email },
    { $set: { passwordHash: await createPasswordHash(password) } }
  );
  if (update.matchedCount !== 1) {
    response.status(400).json({ error: 'এই account আর পাওয়া যাচ্ছে না।' });
    return;
  }

  await Promise.all([
    sessions.deleteMany({ userId: reset.userId }),
    passwordResets.deleteMany({ userId: reset.userId }),
  ]);
  response.status(200).json({ message: 'Password বদলানো হয়েছে। নতুন password দিয়ে লগইন করুন।' });
}

async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const [algorithm, saltHex, hashHex] = storedHash.split('$');
  if (algorithm !== 'scrypt' || !saltHex || !hashHex || !/^[a-f0-9]+$/i.test(saltHex + hashHex)) {
    return false;
  }
  const expected = Buffer.from(hashHex, 'hex');
  if (expected.length !== PASSWORD_HASH_LENGTH) return false;
  const actual = await derivePassword(password, Buffer.from(saltHex, 'hex'));
  return timingSafeEqual(actual, expected);
}

async function handleLogin(
  db: Db,
  request: AuthRequest,
  response: AuthResponse
): Promise<void> {
  const body = await parseRequestBody(request);
  const email = normalizeEmail(body?.email);
  const password = body?.password;
  if (!email || typeof password !== 'string' || password.length > 128) {
    response.status(400).json({ error: 'ইমেইল ও পাসওয়ার্ড সঠিকভাবে দিন।' });
    return;
  }

  const { users } = getAuthCollections(db);
  const record = await users.findOne({ _id: email });
  if (!record || !(await verifyPassword(password, record.passwordHash))) {
    response.status(401).json({ error: 'ইমেইল বা পাসওয়ার্ড সঠিক নয়।' });
    return;
  }

  const user = { id: record.id, email: record.email };
  await createSession(db, user, response);
  response.status(200).json({ user });
}

export async function getAuthenticatedUser(
  request: IncomingMessage
): Promise<AuthenticatedUser | null> {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token) return null;
  const db = await getMongoDb();
  if (!db) throw new Error('MongoDB is not configured');
  const { users, sessions } = getAuthCollections(db);
  const session = await sessions.findOne({
    _id: hashToken(token),
    expiresAt: { $gt: new Date() },
  });
  if (!session) return null;
  const user = await users.findOne(
    { _id: session.userEmail },
    { projection: { _id: 0, id: 1, email: 1 } }
  );
  return user ? { id: user.id, email: user.email } : null;
}

export async function handleAuthAction(
  request: AuthRequest,
  response: AuthResponse,
  action: string
): Promise<void> {
  response.setHeader('Cache-Control', 'no-store');
  const allowedActions = [
    'register',
    'login',
    'session',
    'logout',
    'forgot-password',
    'reset-password',
  ];
  if (!allowedActions.includes(action)) {
    response.status(404).json({ error: 'এন্ডপয়েন্ট পাওয়া যায়নি।' });
    return;
  }

  const expectedMethod = action === 'session' ? 'GET' : 'POST';
  if (request.method !== expectedMethod) {
    response.status(405).json({ error: 'এই request method অনুমোদিত নয়।' });
    return;
  }
  if (expectedMethod === 'POST' && !hasSameOrigin(request)) {
    response.status(403).json({ error: 'এই request অনুমোদিত নয়।' });
    return;
  }

  try {
    const db = await getMongoDb();
    if (!db) {
      response.status(503).json({ error: 'MongoDB সংযোগ সেটআপ করা নেই।' });
      return;
    }

    if (action === 'register') {
      await handleRegister(db, request, response);
      return;
    }
    if (action === 'login') {
      await handleLogin(db, request, response);
      return;
    }
    if (action === 'forgot-password') {
      await handleForgotPassword(db, request, response);
      return;
    }
    if (action === 'reset-password') {
      await handleResetPassword(db, request, response);
      return;
    }
    if (action === 'session') {
      response.status(200).json({ user: await getAuthenticatedUser(request) });
      return;
    }

    const token = readCookie(request, SESSION_COOKIE);
    if (token) {
      const { sessions } = getAuthCollections(db);
      await sessions.deleteOne({ _id: hashToken(token) });
    }
    response.setHeader('Set-Cookie', cookieValue('', 0));
    response.status(200).json({ ok: true });
  } catch {
    response.status(503).json({ error: 'Authentication service সাময়িকভাবে পাওয়া যাচ্ছে না।' });
  }
}