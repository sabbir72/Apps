import {
  createPublicKey,
  createHash,
  randomBytes,
  randomUUID,
  scrypt,
  timingSafeEqual,
  verify as verifySignature,
} from 'node:crypto';
import type { JsonWebKey as NodeJsonWebKey } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Collection, Db, Document } from 'mongodb';
import nodemailer from 'nodemailer';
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
  query?: Record<string, unknown>;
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

interface GoogleIdTokenClaims {
  iss?: string;
  aud?: string | string[];
  sub?: string;
  email?: string;
  email_verified?: boolean | string;
  exp?: number;
  iat?: number;
  nonce?: string;
}

interface GoogleJwk extends JsonWebKey {
  kid?: string;
  alg?: string;
  use?: string;
}

const GOOGLE_STATE_COOKIE = 'takalog_google_state';
const GOOGLE_NONCE_COOKIE = 'takalog_google_nonce';
let cachedGoogleKeys: GoogleJwk[] = [];
let googleKeysExpireAt = 0;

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
  if (email.length > 254 || !/^[^\s@]+@gmail\.com$/.test(email)) return null;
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

function cookieValue(token: string, maxAge: number, name = SESSION_COOKIE): string {
  const secure = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
  return `${name}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
}

function readQueryValue(request: AuthRequest, key: string): string | null {
  const value = request.query?.[key];
  if (typeof value === 'string') return value;
  return Array.isArray(value) && typeof value[0] === 'string' ? value[0] : null;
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
  const gmailUser = process.env.GMAIL_USER?.trim().toLowerCase();
  const gmailAppPassword = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, '');
  const senderValue = process.env.AUTH_FROM_EMAIL?.trim() || (gmailUser ? `TakaLog <${gmailUser}>` : '');
  const escapedUrl = resetUrl.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  const htmlContent = `<p>আপনার TakaLog পাসওয়ার্ড reset করতে নিচের link ব্যবহার করুন। Linkটি ২০ মিনিটের মধ্যে একবার ব্যবহার করা যাবে।</p><p><a href="${escapedUrl}">পাসওয়ার্ড reset করুন</a></p><p>আপনি request না করলে এই email উপেক্ষা করুন।</p>`;
  const brevoApiKey = process.env.BREVO_API_KEY;
  const resendApiKey = process.env.RESEND_API_KEY;

  if (gmailUser && gmailAppPassword) {
    const sender = parseSender(senderValue);
    if (!sender || sender.email.toLowerCase() !== gmailUser) {
      throw new Error('AUTH_FROM_EMAIL must match GMAIL_USER for Gmail SMTP');
    }
    const transporter = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: { user: gmailUser, pass: gmailAppPassword },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 10000,
    });
    await transporter.sendMail({
      from: senderValue,
      to: email,
      subject: 'Reset your TakaLog password',
      html: htmlContent,
    });
    return;
  }

  const sender = senderValue ? parseSender(senderValue) : null;
  if (!sender) throw new Error('A valid AUTH_FROM_EMAIL is required');

  const response = resendApiKey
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
    : brevoApiKey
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
    : null;

  if (!response) throw new Error('Configure GMAIL_USER and GMAIL_APP_PASSWORD, RESEND_API_KEY, or BREVO_API_KEY');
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

function getGoogleRedirectUri(request: AuthRequest): { baseUrl: string; redirectUri: string } | null {
  const baseUrl = getAppBaseUrl(request);
  if (!baseUrl) return null;
  const configuredRedirect = process.env.GOOGLE_REDIRECT_URI?.trim();
  return {
    baseUrl,
    redirectUri: configuredRedirect || new URL('/api/auth/google-callback', baseUrl).toString(),
  };
}

function redirectToAuthResult(response: AuthResponse, baseUrl: string, error?: string): void {
  const destination = new URL('/', baseUrl);
  if (error) destination.searchParams.set('authError', error);
  response.statusCode = 302;
  response.setHeader('Location', destination.toString());
  response.end();
}

function appendCookies(response: AuthResponse, cookies: string[]): void {
  const existing = response.getHeader('Set-Cookie');
  const values = Array.isArray(existing) ? existing.map(String) : existing ? [String(existing)] : [];
  response.setHeader('Set-Cookie', [...values, ...cookies]);
}

async function handleGoogleStart(request: AuthRequest, response: AuthResponse): Promise<void> {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirect = getGoogleRedirectUri(request);
  if (!clientId || !clientSecret || !redirect) {
    if (redirect) {
      redirectToAuthResult(response, redirect.baseUrl);
    } else {
      response.status(503).json({ error: 'Google login setup করা নেই।' });
    }
    return;
  }

  const state = randomBytes(32).toString('base64url');
  const nonce = randomBytes(32).toString('base64url');
  appendCookies(response, [
    cookieValue(state, 600, GOOGLE_STATE_COOKIE),
    cookieValue(nonce, 600, GOOGLE_NONCE_COOKIE),
  ]);

  const authorizationUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authorizationUrl.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirect.redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    nonce,
    prompt: 'select_account',
  }).toString();
  response.statusCode = 302;
  response.setHeader('Location', authorizationUrl.toString());
  response.end();
}

async function getGoogleSigningKey(kid: string): Promise<GoogleJwk | null> {
  if (Date.now() >= googleKeysExpireAt || cachedGoogleKeys.length === 0) {
    const response = await fetch('https://www.googleapis.com/oauth2/v3/certs');
    if (!response.ok) throw new Error('Google signing keys unavailable');
    const body = (await response.json()) as { keys?: GoogleJwk[] };
    cachedGoogleKeys = Array.isArray(body.keys) ? body.keys : [];
    const cacheControl = response.headers.get('cache-control') || '';
    const maxAge = Number(cacheControl.match(/max-age=(\d+)/)?.[1] || 3600);
    googleKeysExpireAt = Date.now() + Math.max(60, maxAge) * 1000;
  }
  return cachedGoogleKeys.find((key) => key.kid === kid && key.kty === 'RSA') || null;
}

async function verifyGoogleIdToken(
  token: string,
  clientId: string,
  expectedNonce: string
): Promise<{ sub: string; email: string } | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  let header: { alg?: string; kid?: string };
  let claims: GoogleIdTokenClaims;
  try {
    header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')) as typeof header;
    claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as GoogleIdTokenClaims;
  } catch {
    return null;
  }

  if (header.alg !== 'RS256' || !header.kid || typeof claims.sub !== 'string' || !claims.sub) {
    return null;
  }
  const audienceMatches =
    claims.aud === clientId || (Array.isArray(claims.aud) && claims.aud.includes(clientId));
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (
    !audienceMatches ||
    (claims.iss !== 'https://accounts.google.com' && claims.iss !== 'accounts.google.com') ||
    typeof claims.exp !== 'number' || claims.exp <= nowSeconds ||
    typeof claims.iat !== 'number' || claims.iat > nowSeconds + 60 ||
    (claims.email_verified !== true && claims.email_verified !== 'true') ||
    typeof claims.nonce !== 'string' ||
    Buffer.byteLength(claims.nonce) !== Buffer.byteLength(expectedNonce) ||
    !timingSafeEqual(Buffer.from(claims.nonce), Buffer.from(expectedNonce))
  ) {
    return null;
  }

  const email = normalizeEmail(claims.email);
  if (!email) return null;

  const key = await getGoogleSigningKey(header.kid);
  if (!key) return null;
  const verified = verifySignature(
    'RSA-SHA256',
    Buffer.from(`${parts[0]}.${parts[1]}`),
    createPublicKey({ key: key as unknown as NodeJsonWebKey, format: 'jwk' }),
    Buffer.from(parts[2], 'base64url')
  );
  return verified ? { sub: claims.sub, email } : null;
}

async function findOrCreateGoogleUser(
  db: Db,
  googleUser: { sub: string; email: string }
): Promise<AuthenticatedUser | null> {
  const { users } = getAuthCollections(db);
  const byGoogleId = await users.findOne({ googleSub: googleUser.sub });
  if (byGoogleId) return { id: byGoogleId.id, email: byGoogleId.email };

  const byEmail = await users.findOne({ _id: googleUser.email });
  if (byEmail) {
    if (byEmail.googleSub && byEmail.googleSub !== googleUser.sub) return null;
    await users.updateOne({ _id: googleUser.email }, { $set: { googleSub: googleUser.sub } });
    return { id: byEmail.id, email: byEmail.email };
  }

  const user: UserRecord = {
    _id: googleUser.email,
    id: randomUUID(),
    email: googleUser.email,
    googleSub: googleUser.sub,
    passwordHash: '',
    createdAt: new Date().toISOString(),
  };
  try {
    await users.insertOne(user);
    return { id: user.id, email: user.email };
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 11000) {
      const racedUser = await users.findOne({ _id: googleUser.email });
      if (racedUser && (!racedUser.googleSub || racedUser.googleSub === googleUser.sub)) {
        await users.updateOne({ _id: googleUser.email }, { $set: { googleSub: googleUser.sub } });
        return { id: racedUser.id, email: racedUser.email };
      }
      return null;
    }
    throw error;
  }
}

async function handleGoogleCallback(
  db: Db,
  request: AuthRequest,
  response: AuthResponse
): Promise<void> {
  const redirect = getGoogleRedirectUri(request);
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!redirect || !clientId || !clientSecret) {
    response.status(503).json({ error: 'Google login setup করা নেই।' });
    return;
  }

  const clearOAuthCookies = [
    cookieValue('', 0, GOOGLE_STATE_COOKIE),
    cookieValue('', 0, GOOGLE_NONCE_COOKIE),
  ];
  const state = readQueryValue(request, 'state');
  const code = readQueryValue(request, 'code');
  const stateCookie = readCookie(request, GOOGLE_STATE_COOKIE);
  const nonceCookie = readCookie(request, GOOGLE_NONCE_COOKIE);
  if (
    readQueryValue(request, 'error') ||
    !state || !stateCookie ||
    Buffer.byteLength(state) !== Buffer.byteLength(stateCookie) ||
    !timingSafeEqual(Buffer.from(state), Buffer.from(stateCookie)) ||
    !nonceCookie || !code
  ) {
    appendCookies(response, clearOAuthCookies);
    redirectToAuthResult(response, redirect.baseUrl, 'google_signin_failed');
    return;
  }

  try {
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirect.redirectUri,
        grant_type: 'authorization_code',
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!tokenResponse.ok) throw new Error('Google token exchange failed');
    const tokenBody = (await tokenResponse.json()) as { id_token?: unknown };
    if (typeof tokenBody.id_token !== 'string') throw new Error('Google ID token missing');

    const googleUser = await verifyGoogleIdToken(tokenBody.id_token, clientId, nonceCookie);
    if (!googleUser) {
      appendCookies(response, clearOAuthCookies);
      redirectToAuthResult(response, redirect.baseUrl, 'google_gmail_required');
      return;
    }

    const user = await findOrCreateGoogleUser(db, googleUser);
    if (!user) {
      appendCookies(response, clearOAuthCookies);
      redirectToAuthResult(response, redirect.baseUrl, 'google_account_conflict');
      return;
    }

    await createSession(db, user, response);
    appendCookies(response, clearOAuthCookies);
    redirectToAuthResult(response, redirect.baseUrl);
  } catch {
    appendCookies(response, clearOAuthCookies);
    redirectToAuthResult(response, redirect.baseUrl, 'google_signin_failed');
  }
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
      error: 'শুধু সঠিক @gmail.com address এবং ১২ থেকে ১২৮ অক্ষরের password ব্যবহার করুন।',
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
  const gmailConfigured = Boolean(
    process.env.GMAIL_USER?.trim() && process.env.GMAIL_APP_PASSWORD?.trim()
  );
  const apiMailConfigured = Boolean(
    process.env.AUTH_FROM_EMAIL && (process.env.RESEND_API_KEY || process.env.BREVO_API_KEY)
  );
  if (!gmailConfigured && !apiMailConfigured) {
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
    response.status(400).json({ error: 'সঠিক Gmail address দিন।' });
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
    response.status(400).json({ error: 'সঠিক Gmail address ও password দিন।' });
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
    'google-start',
    'google-callback',
  ];
  if (!allowedActions.includes(action)) {
    response.status(404).json({ error: 'এন্ডপয়েন্ট পাওয়া যায়নি।' });
    return;
  }

  const expectedMethod =
    action === 'session' || action === 'google-start' || action === 'google-callback'
      ? 'GET'
      : 'POST';
  if (request.method !== expectedMethod) {
    response.status(405).json({ error: 'এই request method অনুমোদিত নয়।' });
    return;
  }
  if (expectedMethod === 'POST' && !hasSameOrigin(request)) {
    response.status(403).json({ error: 'এই request অনুমোদিত নয়।' });
    return;
  }

  if (action === 'google-start') {
    await handleGoogleStart(request, response);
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
    if (action === 'google-callback') {
      await handleGoogleCallback(db, request, response);
      return;
    }
    if (action === 'session') {
      response.status(200).json({
        user: await getAuthenticatedUser(request),
        googleLoginEnabled: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
      });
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