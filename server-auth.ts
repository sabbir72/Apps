import {
  createPublicKey,
  createHash,
  randomBytes,
  randomInt,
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
const MAX_OTP_ATTEMPTS = 5;
const MAX_RECOVERY_ATTEMPTS = 5;
const RECOVERY_LOCK_MS = 15 * 60 * 1000;
const PASSWORD_HASH_LENGTH = 64;

export interface AuthenticatedUser {
  id: string;
  email: string;
  name?: string;
  username?: string;
  phone?: string;
}

interface UserRecord extends Document {
  _id: string;
  id: string;
  email: string;
  name?: string;
  username?: string;
  phone?: string;
  passwordHash: string;
  recoveryCodeHash?: string;
  recoveryFailedAttempts?: number;
  recoveryLockedUntil?: Date;
  createdAt: string;
  updatedAt?: string;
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
  otpHash?: string;
  tokenHash?: string;
  attempts?: number;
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
  name?: unknown;
  username?: unknown;
  phone?: unknown;
  email?: unknown;
  identifier?: unknown;
  password?: unknown;
  token?: unknown;
  otp?: unknown;
  recoveryCode?: unknown;
}

interface GoogleIdTokenClaims {
  iss?: string;
  aud?: string | string[];
  sub?: string;
  email?: string;
  name?: string;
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
let defaultUserInitSignature: string | null = null;
let defaultUserInitPromise: Promise<void> | null = null;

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

function normalizeUserName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const cleaned = value.trim().replace(/\s+/g, ' ');
  if (cleaned.length < 2 || cleaned.length > 80) return null;
  return cleaned;
}

function normalizeUsername(value: unknown): string | null | 'empty' {
  if (value === undefined || value === null) return 'empty';
  if (typeof value !== 'string') return null;
  const cleaned = value.trim().replace(/^@+/, '').toLowerCase();
  if (!cleaned) return 'empty';
  if (cleaned.length < 3 || cleaned.length > 30) return null;
  if (!/^[a-z0-9._-]+$/.test(cleaned) || !/[a-z0-9]/.test(cleaned)) return null;
  return cleaned;
}

function normalizeUserPhone(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const cleaned = value.trim().replace(/\s+/g, ' ');
  if (cleaned.length < 6 || cleaned.length > 20) return null;
  if (!/^[+0-9()\-\s]+$/.test(cleaned)) return null;
  const digitsCount = cleaned.replace(/\D/g, '').length;
  if (digitsCount < 6 || digitsCount > 16) return null;
  return cleaned;
}

function toAuthenticatedUser(record: {
  id: string;
  email: string;
  name?: string;
  username?: string;
  phone?: string;
}): AuthenticatedUser {
  const user: AuthenticatedUser = { id: record.id, email: record.email };
  if (typeof record.name === 'string' && record.name.trim()) {
    user.name = record.name.trim();
  }
  if (typeof record.username === 'string' && record.username.trim()) {
    user.username = record.username.trim().toLowerCase();
  }
  if (typeof record.phone === 'string' && record.phone.trim()) {
    user.phone = record.phone.trim();
  }
  return user;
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

function isEmailRecoveryConfigured(): boolean {
  const gmailConfigured = Boolean(
    process.env.GMAIL_USER?.trim() && process.env.GMAIL_APP_PASSWORD?.trim()
  );
  const apiMailConfigured = Boolean(
    process.env.AUTH_FROM_EMAIL && (process.env.RESEND_API_KEY || process.env.BREVO_API_KEY)
  );
  return gmailConfigured || apiMailConfigured;
}

function generateBackupRecoveryCode(): { formatted: string; normalized: string } {
  const hex = randomBytes(8).toString('hex').toUpperCase();
  const formatted = `TL-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}`;
  return { formatted, normalized: hex };
}

function normalizeRecoveryCodeInput(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const cleaned = value.trim().toUpperCase().replace(/^TL-?/, '').replace(/[\s-]+/g, '');
  return /^[A-F0-9]{16}$/.test(cleaned) ? cleaned : null;
}

async function sendPasswordResetEmail(email: string, resetUrl: string, otp: string): Promise<void> {
  const gmailUser = process.env.GMAIL_USER?.trim().toLowerCase();
  const gmailAppPassword = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, '');
  const senderValue = process.env.AUTH_FROM_EMAIL?.trim() || (gmailUser ? `TakaLog <${gmailUser}>` : '');
  const escapedUrl = resetUrl.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  const htmlContent = `
    <div style="font-family: sans-serif; line-height: 1.6; color: #0f172a; max-width: 480px;">
      <p>আপনার <strong>TakaLog</strong> অ্যাকাউন্টের পাসওয়ার্ড রিসেট করতে নিচের <strong>৬ সংখ্যার কোড</strong>টি অ্যাপে লিখুন অথবা সরাসরি বাটনে ক্লিক করুন (মেয়াদ ২০ মিনিট):</p>
      <div style="margin: 18px 0; padding: 14px 18px; background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 12px; text-align: center;">
        <div style="font-size: 12px; color: #047857; font-weight: 700;">ভেরিফিকেশন কোড</div>
        <div style="font-size: 30px; letter-spacing: 6px; font-weight: 800; color: #064e3b; margin-top: 4px;">${otp}</div>
      </div>
      <p style="text-align: center; margin: 18px 0;">
        <a href="${escapedUrl}" style="display: inline-block; padding: 12px 22px; background: #059669; color: #ffffff; text-decoration: none; border-radius: 10px; font-weight: 700;">সরাসরি পাসওয়ার্ড রিসেট করুন</a>
      </p>
      <p style="font-size: 12px; color: #64748b;">আপনি এই অনুরোধ না করে থাকলে ইমেইলটি উপেক্ষা করুন।</p>
    </div>
  `;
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
): Promise<{ sub: string; email: string; name?: string } | null> {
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
  const name = normalizeUserName(claims.name) || undefined;

  const key = await getGoogleSigningKey(header.kid);
  if (!key) return null;
  const verified = verifySignature(
    'RSA-SHA256',
    Buffer.from(`${parts[0]}.${parts[1]}`),
    createPublicKey({ key: key as unknown as NodeJsonWebKey, format: 'jwk' }),
    Buffer.from(parts[2], 'base64url')
  );
  return verified ? { sub: claims.sub, email, ...(name ? { name } : {}) } : null;
}

async function findOrCreateGoogleUser(
  db: Db,
  googleUser: { sub: string; email: string; name?: string }
): Promise<AuthenticatedUser | null> {
  const { users } = getAuthCollections(db);
  const byGoogleId = await users.findOne({ googleSub: googleUser.sub });
  if (byGoogleId) {
    if (!byGoogleId.name && googleUser.name) {
      await users.updateOne({ _id: byGoogleId._id }, { $set: { name: googleUser.name } });
      return toAuthenticatedUser({ ...byGoogleId, name: googleUser.name });
    }
    return toAuthenticatedUser(byGoogleId);
  }

  const byEmail = await users.findOne({ _id: googleUser.email });
  if (byEmail) {
    if (byEmail.googleSub && byEmail.googleSub !== googleUser.sub) return null;
    const updates: Partial<UserRecord> = { googleSub: googleUser.sub };
    if (!byEmail.name && googleUser.name) updates.name = googleUser.name;
    await users.updateOne({ _id: googleUser.email }, { $set: updates });
    return toAuthenticatedUser({ ...byEmail, ...updates });
  }

  const user: UserRecord = {
    _id: googleUser.email,
    id: randomUUID(),
    email: googleUser.email,
    ...(googleUser.name ? { name: googleUser.name } : {}),
    googleSub: googleUser.sub,
    passwordHash: '',
    createdAt: new Date().toISOString(),
  };
  try {
    await users.insertOne(user);
    return toAuthenticatedUser(user);
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 11000) {
      const racedUser = await users.findOne({ _id: googleUser.email });
      if (racedUser && (!racedUser.googleSub || racedUser.googleSub === googleUser.sub)) {
        const updates: Partial<UserRecord> = { googleSub: googleUser.sub };
        if (!racedUser.name && googleUser.name) updates.name = googleUser.name;
        await users.updateOne({ _id: googleUser.email }, { $set: updates });
        return toAuthenticatedUser({ ...racedUser, ...updates });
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
  const name = normalizeUserName(body?.name);
  const usernameResult = normalizeUsername(body?.username);
  const phone = normalizeUserPhone(body?.phone);
  const email = normalizeEmail(body?.email);
  const password = body?.password;

  if (!name) {
    response.status(400).json({ error: 'আপনার নাম লিখুন (কমপক্ষে ২ অক্ষর)।' });
    return;
  }
  if (usernameResult === null) {
    response.status(400).json({
      error: 'সঠিক ইউজারনেম দিন (৩-৩০ অক্ষর, শুধু ইংরেজি ছোট অক্ষর, সংখ্যা, ., _ বা -)।',
    });
    return;
  }
  if (!phone) {
    response.status(400).json({ error: 'সঠিক মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)।' });
    return;
  }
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

  if (usernameResult !== 'empty') {
    const existingUsername = await users.findOne(
      { username: usernameResult },
      { projection: { _id: 1 } }
    );
    if (existingUsername) {
      response.status(409).json({ error: 'এই ইউজারনেমটি আগেই নেওয়া হয়েছে। অন্য একটি লিখুন।' });
      return;
    }
  }

  const passwordHash = await createPasswordHash(password);
  const recovery = generateBackupRecoveryCode();
  const recoveryCodeHash = await createPasswordHash(recovery.normalized);
  const user: AuthenticatedUser = {
    id: randomUUID(),
    email,
    name,
    phone,
    ...(usernameResult !== 'empty' ? { username: usernameResult } : {}),
  };
  try {
    await users.insertOne({
      _id: email,
      ...user,
      passwordHash,
      recoveryCodeHash,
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
  response.status(201).json({ user, recoveryCode: recovery.formatted });
}

async function handleForgotPassword(
  db: Db,
  request: AuthRequest,
  response: AuthResponse
): Promise<void> {
  if (!isEmailRecoveryConfigured()) {
    response.status(503).json({
      error: 'ইমেইল রিসেট সার্ভিস সেটআপ করা নেই। নিচের ব্যাকআপ রিকভারি কোড বা Google লগইন ব্যবহার করুন।',
    });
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
      message: 'এই email-এ account থাকলে ৬ সংখ্যার কোড ও রিসেট লিংক পাঠানো হয়েছে।',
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
      message: 'ইতিমধ্যে একটি কোড পাঠানো হয়েছে। অনুগ্রহ করে ইনবক্স/স্প্যাম দেখুন অথবা ১ মিনিট পর আবার চেষ্টা করুন।',
    });
    return;
  }

  const token = randomBytes(32).toString('base64url');
  const tokenHash = hashToken(token);
  const otp = randomInt(0, 1_000_000).toString().padStart(6, '0');
  const otpHash = hashToken(`${email}:${otp}`);

  await passwordResets.deleteMany({ email });
  await passwordResets.insertOne({
    _id: tokenHash,
    email,
    userId: user.id,
    otpHash,
    tokenHash,
    attempts: 0,
    expiresAt: new Date(Date.now() + PASSWORD_RESET_DURATION_MS),
    createdAt: new Date().toISOString(),
  });

  try {
    const resetUrl = new URL('/', baseUrl);
    resetUrl.hash = new URLSearchParams({ reset: token }).toString();
    await sendPasswordResetEmail(email, resetUrl.toString(), otp);
  } catch {
    await passwordResets.deleteOne({ _id: tokenHash });
    await users.updateOne({ _id: email, resetEmailSentAt: sentAt }, { $unset: { resetEmailSentAt: '' } });
    response.status(503).json({ error: 'Reset email পাঠানো যায়নি। কিছুক্ষণ পরে আবার চেষ্টা করুন।' });
    return;
  }

  response.status(200).json({
    message: 'আপনার Gmail-এ ৬ সংখ্যার কোড ও রিসেট লিংক পাঠানো হয়েছে (ইনবক্স বা স্প্যাম ফোল্ডার দেখুন)।',
  });
}

async function handleResetPassword(
  db: Db,
  request: AuthRequest,
  response: AuthResponse
): Promise<void> {
  const body = await parseRequestBody(request);
  const token = body?.token;
  const otp = typeof body?.otp === 'string' ? body.otp.trim() : '';
  const email = normalizeEmail(body?.email);
  const recoveryCodeNormalized = normalizeRecoveryCodeInput(body?.recoveryCode);
  const password = body?.password;

  if (typeof password !== 'string' || password.length < 12 || password.length > 128) {
    response.status(400).json({ error: 'নতুন পাসওয়ার্ড ১২ থেকে ১২৮ অক্ষরের মধ্যে হতে হবে।' });
    return;
  }

  const { users, sessions, passwordResets } = getAuthCollections(db);

  // Mode 1: Backup Recovery Code reset (works even without email SMTP setup)
  if (body?.recoveryCode !== undefined) {
    if (!email || !recoveryCodeNormalized) {
      response.status(400).json({ error: 'সঠিক Gmail ও ১৬ অক্ষরের রিকভারি কোড (TL-XXXX-...) দিন।' });
      return;
    }

    const userRecord = await users.findOne({ _id: email });
    if (!userRecord || !userRecord.recoveryCodeHash) {
      response.status(400).json({ error: 'এই অ্যাকাউন্টে কোনো ব্যাকআপ রিকভারি কোড সেট করা নেই।' });
      return;
    }

    if (userRecord.recoveryLockedUntil && new Date(userRecord.recoveryLockedUntil) > new Date()) {
      response.status(429).json({ error: 'অনেকবার ভুল কোড দেওয়া হয়েছে। ১৫ মিনিট পরে আবার চেষ্টা করুন।' });
      return;
    }

    const validRecovery = await verifyPassword(recoveryCodeNormalized, userRecord.recoveryCodeHash);
    if (!validRecovery) {
      const nextAttempts = (userRecord.recoveryFailedAttempts || 0) + 1;
      const shouldLock = nextAttempts >= MAX_RECOVERY_ATTEMPTS;
      await users.updateOne(
        { _id: email },
        shouldLock
          ? {
              $set: {
                recoveryFailedAttempts: 0,
                recoveryLockedUntil: new Date(Date.now() + RECOVERY_LOCK_MS),
              },
            }
          : { $set: { recoveryFailedAttempts: nextAttempts } }
      );
      response.status(400).json({
        error: shouldLock
          ? 'অনেকবার ভুল রিকভারি কোড দেওয়ায় ১৫ মিনিটের জন্য লক করা হয়েছে।'
          : `রিকভারি কোড সঠিক নয় (আর ${MAX_RECOVERY_ATTEMPTS - nextAttempts} বার চেষ্টা করা যাবে)।`,
      });
      return;
    }

    const nextRecovery = generateBackupRecoveryCode();
    const [newPasswordHash, nextRecoveryHash] = await Promise.all([
      createPasswordHash(password),
      createPasswordHash(nextRecovery.normalized),
    ]);

    await users.updateOne(
      { _id: email },
      {
        $set: { passwordHash: newPasswordHash, recoveryCodeHash: nextRecoveryHash },
        $unset: { recoveryFailedAttempts: '', recoveryLockedUntil: '' },
      }
    );

    await Promise.all([
      sessions.deleteMany({ userId: userRecord.id }),
      passwordResets.deleteMany({ userId: userRecord.id }),
    ]);

    const authUser = toAuthenticatedUser(userRecord);
    await createSession(db, authUser, response);
    response.status(200).json({
      user: authUser,
      recoveryCode: nextRecovery.formatted,
      message: 'পাসওয়ার্ড পরিবর্তন ও লগইন সম্পন্ন হয়েছে! ভবিষ্যতের জন্য নতুন ব্যাকআপ কোডটি সেভ করুন।',
    });
    return;
  }

  // Mode 2: 6-digit Email OTP reset inside the app
  if (otp) {
    if (!email || !/^\d{6}$/.test(otp)) {
      response.status(400).json({ error: 'সঠিক Gmail ও ৬ সংখ্যার কোড দিন।' });
      return;
    }

    const activeReset = await passwordResets.findOne({
      email,
      otpHash: { $exists: true },
      expiresAt: { $gt: new Date() },
    });

    if (!activeReset || !activeReset.otpHash) {
      response.status(400).json({ error: 'কোডটি মেয়াদোত্তীর্ণ বা পাওয়া যায়নি। নতুন কোড নিন।' });
      return;
    }

    const expectedBuf = Buffer.from(activeReset.otpHash, 'utf8');
    const actualBuf = Buffer.from(hashToken(`${email}:${otp}`), 'utf8');
    const otpMatches =
      expectedBuf.length === actualBuf.length && timingSafeEqual(expectedBuf, actualBuf);

    if (!otpMatches) {
      const nextAttempts = (activeReset.attempts || 0) + 1;
      if (nextAttempts >= MAX_OTP_ATTEMPTS) {
        await passwordResets.deleteOne({ _id: activeReset._id });
        response.status(400).json({ error: 'অনেকবার ভুল কোড দেওয়ায় কোডটি বাতিল হয়েছে। নতুন কোড পাঠান।' });
      } else {
        await passwordResets.updateOne({ _id: activeReset._id }, { $set: { attempts: nextAttempts } });
        response.status(400).json({
          error: `কোডটি সঠিক নয় (আর ${MAX_OTP_ATTEMPTS - nextAttempts} বার চেষ্টা করা যাবে)।`,
        });
      }
      return;
    }

    const consumed = await passwordResets.findOneAndDelete({
      _id: activeReset._id,
      otpHash: activeReset.otpHash,
      expiresAt: { $gt: new Date() },
    });
    if (!consumed) {
      response.status(400).json({ error: 'কোডটি মেয়াদোত্তীর্ণ বা আগে ব্যবহার করা হয়েছে।' });
      return;
    }

    const update = await users.findOneAndUpdate(
      { _id: consumed.email },
      { $set: { passwordHash: await createPasswordHash(password) } },
      { returnDocument: 'after', projection: { _id: 0, id: 1, email: 1, name: 1, username: 1, phone: 1 } }
    );
    if (!update) {
      response.status(400).json({ error: 'এই account আর পাওয়া যাচ্ছে না।' });
      return;
    }

    await Promise.all([
      sessions.deleteMany({ userId: consumed.userId }),
      passwordResets.deleteMany({ userId: consumed.userId }),
    ]);

    const authUser = toAuthenticatedUser(update);
    await createSession(db, authUser, response);
    response.status(200).json({
      user: authUser,
      message: 'পাসওয়ার্ড পরিবর্তন ও লগইন সম্পন্ন হয়েছে!',
    });
    return;
  }

  // Mode 3: Email Reset Link Token (/#reset=...)
  if (typeof token !== 'string' || token.length < 32 || token.length > 128) {
    response.status(400).json({ error: 'রিসেট লিংক বা ৬ সংখ্যার কোড সঠিক নয়।' });
    return;
  }

  const tokenHash = hashToken(token);
  const reset = await passwordResets.findOneAndDelete({
    $or: [{ tokenHash }, { _id: tokenHash }],
    expiresAt: { $gt: new Date() },
  });
  if (!reset) {
    response.status(400).json({ error: 'Reset link মেয়াদোত্তীর্ণ বা আগে ব্যবহার করা হয়েছে। নতুন কোড/লিংক নিন।' });
    return;
  }

  const updatedUser = await users.findOneAndUpdate(
    { _id: reset.email },
    { $set: { passwordHash: await createPasswordHash(password) } },
    { returnDocument: 'after', projection: { _id: 0, id: 1, email: 1, name: 1, username: 1, phone: 1 } }
  );
  if (!updatedUser) {
    response.status(400).json({ error: 'এই account আর পাওয়া যাচ্ছে না।' });
    return;
  }

  await Promise.all([
    sessions.deleteMany({ userId: reset.userId }),
    passwordResets.deleteMany({ userId: reset.userId }),
  ]);

  const authUser = toAuthenticatedUser(updatedUser);
  await createSession(db, authUser, response);
  response.status(200).json({
    user: authUser,
    message: 'পাসওয়ার্ড পরিবর্তন ও লগইন সম্পন্ন হয়েছে!',
  });
}

async function handleGenerateRecoveryCode(
  db: Db,
  request: AuthRequest,
  response: AuthResponse
): Promise<void> {
  const authUser = await getAuthenticatedUser(request);
  if (!authUser) {
    response.status(401).json({ error: 'প্রথমে লগইন করুন।' });
    return;
  }

  const recovery = generateBackupRecoveryCode();
  const recoveryCodeHash = await createPasswordHash(recovery.normalized);
  const { users } = getAuthCollections(db);

  await users.updateOne(
    { _id: authUser.email },
    {
      $set: { recoveryCodeHash },
      $unset: { recoveryFailedAttempts: '', recoveryLockedUntil: '' },
    }
  );

  response.status(200).json({ recoveryCode: recovery.formatted });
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

async function handleProfile(
  db: Db,
  request: AuthRequest,
  response: AuthResponse
): Promise<void> {
  const authUser = await getAuthenticatedUser(request);
  if (!authUser) {
    response.status(401).json({ error: 'প্রথমে লগইন করুন।' });
    return;
  }

  if (request.method === 'GET') {
    response.status(200).json({ user: authUser });
    return;
  }

  const body = await parseRequestBody(request);
  const name = normalizeUserName(body?.name);
  const usernameResult = normalizeUsername(body?.username);
  const rawPhone = body?.phone;
  const hasPhoneInput = typeof rawPhone === 'string' && rawPhone.trim().length > 0;
  const phone = hasPhoneInput ? normalizeUserPhone(rawPhone) : null;

  if (!name) {
    response.status(400).json({ error: 'সঠিক ইউজার নাম লিখুন (কমপক্ষে ২ অক্ষর)।' });
    return;
  }
  if (usernameResult === null) {
    response.status(400).json({
      error: 'সঠিক ইউজারনেম দিন (৩-৩০ অক্ষর, শুধু ইংরেজি ছোট অক্ষর, সংখ্যা, ., _ বা -)।',
    });
    return;
  }
  if (hasPhoneInput && !phone) {
    response.status(400).json({ error: 'সঠিক মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)।' });
    return;
  }

  const { users } = getAuthCollections(db);
  if (usernameResult !== 'empty') {
    const existingUsername = await users.findOne(
      { username: usernameResult, _id: { $ne: authUser.email } },
      { projection: { _id: 1 } }
    );
    if (existingUsername) {
      response.status(409).json({ error: 'এই ইউজারনেমটি আগেই নেওয়া হয়েছে। অন্য একটি লিখুন।' });
      return;
    }
  }

  const setFields: Record<string, string> = {
    name,
    updatedAt: new Date().toISOString(),
  };
  const unsetFields: Record<string, ''> = {};

  if (usernameResult === 'empty') {
    unsetFields.username = '';
  } else {
    setFields.username = usernameResult;
  }

  if (phone) {
    setFields.phone = phone;
  } else if (rawPhone !== undefined) {
    unsetFields.phone = '';
  }

  const updateDoc: Record<string, unknown> = { $set: setFields };
  if (Object.keys(unsetFields).length > 0) {
    updateDoc.$unset = unsetFields;
  }

  const updated = await users.findOneAndUpdate(
    { _id: authUser.email },
    updateDoc,
    { returnDocument: 'after', projection: { _id: 0, id: 1, email: 1, name: 1, username: 1, phone: 1 } }
  );

  if (!updated) {
    response.status(404).json({ error: 'এই অ্যাকাউন্ট আর পাওয়া যাচ্ছে না।' });
    return;
  }

  response.status(200).json({
    user: toAuthenticatedUser(updated),
    message: 'প্রোফাইল তথ্য সফলভাবে সংরক্ষণ করা হয়েছে।',
  });
}

interface DefaultUserEnvConfig {
  email: string;
  password: string;
  username?: string;
  name?: string;
  phone?: string;
}

function getDefaultUserEnvConfig(): DefaultUserEnvConfig | null {
  const email = normalizeEmail(process.env.DEFAULT_USER_EMAIL);
  const password = process.env.DEFAULT_USER_PASSWORD;
  if (!email || typeof password !== 'string' || password.length < 12 || password.length > 128) {
    return null;
  }
  const usernameResult = normalizeUsername(process.env.DEFAULT_USER_USERNAME);
  const username = usernameResult && usernameResult !== 'empty' ? usernameResult : undefined;
  const name = normalizeUserName(process.env.DEFAULT_USER_NAME) || undefined;
  const phone = normalizeUserPhone(process.env.DEFAULT_USER_PHONE) || undefined;
  return { email, password, username, name, phone };
}

async function ensureDefaultUser(db: Db): Promise<boolean> {
  const config = getDefaultUserEnvConfig();
  if (!config) return false;

  const signature = hashToken(`${config.email}:${config.password}`);
  if (defaultUserInitSignature !== signature || !defaultUserInitPromise) {
    defaultUserInitSignature = signature;
    defaultUserInitPromise = (async () => {
      const { users } = getAuthCollections(db);
      const existing = await users.findOne(
        { _id: config.email },
        { projection: { _id: 1, passwordHash: 1 } }
      );
      if (existing) {
        if (!existing.passwordHash) {
          const passwordHash = await createPasswordHash(config.password);
          await users.updateOne(
            { _id: config.email, passwordHash: '' },
            { $set: { passwordHash, updatedAt: new Date().toISOString() } }
          );
        }
        return;
      }

      let safeUsername = config.username;
      if (safeUsername) {
        const usernameTaken = await users.findOne(
          { username: safeUsername },
          { projection: { _id: 1 } }
        );
        if (usernameTaken) safeUsername = undefined;
      }

      const [passwordHash, recovery] = await Promise.all([
        createPasswordHash(config.password),
        Promise.resolve(generateBackupRecoveryCode()),
      ]);
      const recoveryCodeHash = await createPasswordHash(recovery.normalized);

      try {
        await users.insertOne({
          _id: config.email,
          id: randomUUID(),
          email: config.email,
          ...(config.name ? { name: config.name } : {}),
          ...(safeUsername ? { username: safeUsername } : {}),
          ...(config.phone ? { phone: config.phone } : {}),
          passwordHash,
          recoveryCodeHash,
          createdAt: new Date().toISOString(),
        });
      } catch (error) {
        if (!(typeof error === 'object' && error !== null && 'code' in error && error.code === 11000)) {
          throw error;
        }
      }
    })().catch(() => {
      defaultUserInitPromise = null;
      defaultUserInitSignature = null;
    });
  }

  await defaultUserInitPromise;
  return true;
}

async function handleBootstrapDefaultUser(
  db: Db,
  request: AuthRequest,
  response: AuthResponse
): Promise<void> {
  if (getDefaultUserEnvConfig()) {
    response.status(409).json({
      error: 'সার্ভারে আগেই ডিফল্ট অ্যাকাউন্ট সেট করা আছে। সরাসরি লগইন করুন।',
    });
    return;
  }

  const { users } = getAuthCollections(db);
  const existingCount = await users.countDocuments({}, { limit: 1 });
  if (existingCount > 0) {
    response.status(409).json({
      error: 'ডিফল্ট অ্যাকাউন্ট আগেই তৈরি করা হয়েছে। লগইন করুন বা নতুন অ্যাকাউন্ট খুলুন।',
    });
    return;
  }

  const body = await parseRequestBody(request);
  const name = normalizeUserName(body?.name);
  const usernameResult = normalizeUsername(body?.username);
  const rawPhone = body?.phone;
  const hasPhoneInput = typeof rawPhone === 'string' && rawPhone.trim().length > 0;
  const phone = hasPhoneInput ? normalizeUserPhone(rawPhone) : null;
  const email = normalizeEmail(body?.email);
  const password = body?.password;

  if (!name) {
    response.status(400).json({ error: 'আপনার নাম লিখুন (কমপক্ষে ২ অক্ষর)।' });
    return;
  }
  if (usernameResult === null || usernameResult === 'empty') {
    response.status(400).json({
      error: 'সঠিক ইউজার আইডি দিন (৩-৩০ অক্ষর, শুধু ইংরেজি ছোট অক্ষর, সংখ্যা, ., _ বা -)।',
    });
    return;
  }
  if (hasPhoneInput && !phone) {
    response.status(400).json({ error: 'সঠিক মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)।' });
    return;
  }
  if (!email || typeof password !== 'string' || password.length < 12 || password.length > 128) {
    response.status(400).json({
      error: 'শুধু সঠিক @gmail.com address এবং ১২ থেকে ১২৮ অক্ষরের password ব্যবহার করুন।',
    });
    return;
  }

  const passwordHash = await createPasswordHash(password);
  const recovery = generateBackupRecoveryCode();
  const recoveryCodeHash = await createPasswordHash(recovery.normalized);
  const user: AuthenticatedUser = {
    id: randomUUID(),
    email,
    name,
    username: usernameResult,
    ...(phone ? { phone } : {}),
  };

  try {
    // Re-check right before insert to minimize concurrent bootstrap races
    const countNow = await users.countDocuments({}, { limit: 1 });
    if (countNow > 0) {
      response.status(409).json({
        error: 'ডিফল্ট অ্যাকাউন্ট আগেই তৈরি করা হয়েছে। লগইন করুন।',
      });
      return;
    }
    await users.insertOne({
      _id: email,
      ...user,
      passwordHash,
      recoveryCodeHash,
      createdAt: new Date().toISOString(),
    });
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 11000) {
      response.status(409).json({ error: 'এই অ্যাকাউন্ট আগেই তৈরি হয়েছে। লগইন করুন।' });
      return;
    }
    throw error;
  }

  await createSession(db, user, response);
  response.status(201).json({
    user,
    recoveryCode: recovery.formatted,
    message: 'ডিফল্ট ইউজার আইডি ও পাসওয়ার্ড সফলভাবে তৈরি হয়েছে!',
  });
}

async function handleLogin(
  db: Db,
  request: AuthRequest,
  response: AuthResponse
): Promise<void> {
  const body = await parseRequestBody(request);
  const rawIdentifier =
    typeof body?.identifier === 'string'
      ? body.identifier
      : typeof body?.email === 'string'
      ? body.email
      : '';
  const trimmedIdentifier = rawIdentifier.trim();
  const password = body?.password;

  if (!trimmedIdentifier || typeof password !== 'string' || password.length > 128) {
    response.status(400).json({ error: 'সঠিক ইউজার আইডি বা Gmail address এবং password দিন।' });
    return;
  }

  const { users } = getAuthCollections(db);
  let record: UserRecord | null = null;

  if (trimmedIdentifier.includes('@') && !trimmedIdentifier.startsWith('@')) {
    const email = normalizeEmail(trimmedIdentifier);
    if (!email) {
      response.status(400).json({ error: 'সঠিক @gmail.com address অথবা ইউজার আইডি দিন।' });
      return;
    }
    record = await users.findOne({ _id: email });
  } else {
    const username = normalizeUsername(trimmedIdentifier);
    if (!username || username === 'empty') {
      response.status(400).json({ error: 'সঠিক ইউজার আইডি অথবা @gmail.com address দিন।' });
      return;
    }
    record = await users.findOne({ username });
  }

  if (!record || !(await verifyPassword(password, record.passwordHash))) {
    response.status(401).json({ error: 'ইউজার আইডি/ইমেইল বা পাসওয়ার্ড সঠিক নয়।' });
    return;
  }

  const user = toAuthenticatedUser(record);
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
    { projection: { _id: 0, id: 1, email: 1, name: 1, username: 1, phone: 1 } }
  );
  return user ? toAuthenticatedUser(user) : null;
}

export async function handleAuthAction(
  request: AuthRequest,
  response: AuthResponse,
  action: string
): Promise<void> {
  response.setHeader('Cache-Control', 'no-store');
  const allowedActions = [
    'register',
    'bootstrap',
    'login',
    'session',
    'logout',
    'profile',
    'forgot-password',
    'reset-password',
    'recovery-code',
    'google-start',
    'google-callback',
  ];
  if (!allowedActions.includes(action)) {
    response.status(404).json({ error: 'এন্ডপয়েন্ট পাওয়া যায়নি।' });
    return;
  }

  const isMethodAllowed =
    action === 'profile'
      ? request.method === 'GET' || request.method === 'POST'
      : action === 'session' || action === 'google-start' || action === 'google-callback'
      ? request.method === 'GET'
      : request.method === 'POST';

  if (!isMethodAllowed) {
    response.status(405).json({ error: 'এই request method অনুমোদিত নয়।' });
    return;
  }
  if (request.method === 'POST' && !hasSameOrigin(request)) {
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
      if (action === 'session') {
        response.status(200).json({
          user: null,
          googleLoginEnabled: false,
          emailRecoveryEnabled: false,
          needsFirstRunSetup: false,
          dbConfigured: false,
        });
        return;
      }
      response.status(503).json({ error: 'MongoDB সংযোগ সেটআপ করা নেই।' });
      return;
    }

    const defaultUserConfigured = await ensureDefaultUser(db);

    if (action === 'bootstrap') {
      await handleBootstrapDefaultUser(db, request, response);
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
    if (action === 'profile') {
      await handleProfile(db, request, response);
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
    if (action === 'recovery-code') {
      await handleGenerateRecoveryCode(db, request, response);
      return;
    }
    if (action === 'google-callback') {
      await handleGoogleCallback(db, request, response);
      return;
    }
    if (action === 'session') {
      const { users } = getAuthCollections(db);
      const [user, userCount] = await Promise.all([
        getAuthenticatedUser(request),
        users.countDocuments({}, { limit: 1 }),
      ]);
      response.status(200).json({
        user,
        googleLoginEnabled: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
        emailRecoveryEnabled: isEmailRecoveryConfigured(),
        needsFirstRunSetup: !defaultUserConfigured && userCount === 0,
        dbConfigured: true,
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