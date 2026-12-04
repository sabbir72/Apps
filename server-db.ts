import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { MongoClient, type Collection, type Db, type Document } from 'mongodb';
import {
  ALARMS_SCHEMA_VALIDATOR,
  buildWorkspaceCollectionValidator,
  normalizeLedgerDocument,
  PARTIES_SCHEMA_VALIDATOR,
  SETTINGS_SCHEMA_VALIDATOR,
  type StoredLedgerDocument,
  TRANSACTIONS_SCHEMA_VALIDATOR,
} from './server-schema.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const IS_VERCEL = Boolean(process.env.VERCEL);
const DATA_DIR = IS_VERCEL ? path.resolve('/tmp', 'takalog-data') : path.resolve(__dirname, 'data');

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{3,40}$/;
const VALID_IDENT_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;

export type MongoDiagnosticCause =
  | 'ok'
  | 'local_fallback'
  | 'missing_env_var'
  | 'placeholder_credentials'
  | 'ip_access_list_or_cluster_paused'
  | 'auth_failed'
  | 'dns_lookup_failed'
  | 'invalid_uri'
  | 'unknown';

interface ResolvedMongoEnv {
  rawUri: string;
  normalizedUri: string;
  envKeyUsed: string | null;
  hasPlaceholder: boolean;
}

const globalForMongo = globalThis as unknown as {
  __takalogMongoClientPromise?: Promise<MongoClient> | null;
  __takalogSchemaInitPromise?: Promise<void> | null;
  __takalogMongoUriSignature?: string | null;
};

function cleanEnvValue(value: string | undefined): string {
  if (!value) return '';
  let trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    trimmed = trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function redactMongoSecrets(text: string): string {
  return text.replace(/(mongodb(?:\+srv)?:\/\/)[^@\s"'`]+@/gi, '$1***:***@');
}

export function hasPlaceholderCredentials(rawUri: string): boolean {
  const lower = rawUri.toLowerCase();
  return (
    lower.includes('<password>') ||
    lower.includes('<db_password>') ||
    lower.includes('<username>') ||
    lower.includes('<db_username>') ||
    lower.includes('<clustername>')
  );
}

function encodeCredentialPartIfNeeded(part: string): string {
  if (!part) return part;
  const hasUnencodedReserved = /[:/?#[\]@$&+,;=\s]/.test(part);
  const hasInvalidPercent = /%(?![0-9A-Fa-f]{2})/.test(part);
  if (hasUnencodedReserved || hasInvalidPercent) {
    return encodeURIComponent(part);
  }
  return part;
}

export function normalizeMongoUri(rawUri: string): string {
  const cleaned = cleanEnvValue(rawUri);
  if (!cleaned) return '';

  const schemeIdx = cleaned.indexOf('://');
  if (schemeIdx === -1) return cleaned;

  const scheme = cleaned.slice(0, schemeIdx + 3);
  const remainder = cleaned.slice(schemeIdx + 3);
  const lastAt = remainder.lastIndexOf('@');
  if (lastAt === -1) return cleaned;

  const beforeLastAt = remainder.slice(0, lastAt);
  const colonIdx = beforeLastAt.indexOf(':');
  const firstQuestionIdx = beforeLastAt.indexOf('?');

  // Guard against '@' appearing only inside query params without userinfo
  if (firstQuestionIdx !== -1 && (colonIdx === -1 || firstQuestionIdx < colonIdx)) {
    return cleaned;
  }

  const hostAndRest = remainder.slice(lastAt + 1);
  if (colonIdx === -1) {
    return `${scheme}${encodeCredentialPartIfNeeded(beforeLastAt)}@${hostAndRest}`;
  }

  const rawUser = beforeLastAt.slice(0, colonIdx);
  const rawPass = beforeLastAt.slice(colonIdx + 1);
  const encodedUser = encodeCredentialPartIfNeeded(rawUser);
  const encodedPass = encodeCredentialPartIfNeeded(rawPass);

  return `${scheme}${encodedUser}:${encodedPass}@${hostAndRest}`;
}

function resolveMongoEnv(): ResolvedMongoEnv {
  const priorityKeys = ['MONGODB_URI', 'MONGO_URI', 'ATLAS_URI', 'DATABASE_URL'];
  for (const key of priorityKeys) {
    const candidate = cleanEnvValue(process.env[key]);
    if (candidate && (candidate.startsWith('mongodb://') || candidate.startsWith('mongodb+srv://'))) {
      return {
        rawUri: candidate,
        normalizedUri: normalizeMongoUri(candidate),
        envKeyUsed: key,
        hasPlaceholder: hasPlaceholderCredentials(candidate),
      };
    }
  }

  // Fallback for custom-prefixed Vercel Native Atlas Integrations (e.g. TAKALOG_MONGODB_URI)
  for (const [key, val] of Object.entries(process.env)) {
    if (/^(?:[A-Z0-9_]*_)?(?:MONGODB|MONGO|ATLAS)_?URI$/i.test(key)) {
      const candidate = cleanEnvValue(val);
      if (candidate && (candidate.startsWith('mongodb://') || candidate.startsWith('mongodb+srv://'))) {
        return {
          rawUri: candidate,
          normalizedUri: normalizeMongoUri(candidate),
          envKeyUsed: key,
          hasPlaceholder: hasPlaceholderCredentials(candidate),
        };
      }
    }
  }

  // Also detect if MONGODB_URI was set to a malformed non-empty string
  for (const key of ['MONGODB_URI', 'MONGO_URI', 'ATLAS_URI']) {
    const candidate = cleanEnvValue(process.env[key]);
    if (candidate) {
      return {
        rawUri: candidate,
        normalizedUri: candidate,
        envKeyUsed: key,
        hasPlaceholder: hasPlaceholderCredentials(candidate),
      };
    }
  }

  return {
    rawUri: '',
    normalizedUri: '',
    envKeyUsed: null,
    hasPlaceholder: false,
  };
}

function getMongoUri(): string {
  return resolveMongoEnv().normalizedUri;
}

export function classifyMongoError(err: unknown): {
  cause: MongoDiagnosticCause;
  message: string;
  hint: string;
} {
  const rawMsg = err instanceof Error ? err.message : String(err || 'MongoDB connection failed');
  const safeMsg = redactMongoSecrets(rawMsg);
  const lower = safeMsg.toLowerCase();
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? (err as { code?: unknown }).code
      : undefined;

  if (
    lower.includes('placeholder') ||
    hasPlaceholderCredentials(safeMsg)
  ) {
    return {
      cause: 'placeholder_credentials',
      message: safeMsg,
      hint: 'MONGODB_URI-তে <password> বা <db_password> প্লেসহোল্ডার বদলে আসল পাসওয়ার্ড বসান।',
    };
  }

  if (
    lower.includes('authentication failed') ||
    lower.includes('bad auth') ||
    lower.includes('scram') ||
    lower.includes('auth failed') ||
    code === 18 ||
    code === 8000
  ) {
    return {
      cause: 'auth_failed',
      message: safeMsg,
      hint: 'Atlas Database User নাম, পাসওয়ার্ড এবং readWrite পারমিশন ঠিক আছে কিনা যাচাই করুন।',
    };
  }

  if (
    lower.includes('querysrv') ||
    lower.includes('enotfound') ||
    lower.includes('eai_again')
  ) {
    return {
      cause: 'dns_lookup_failed',
      message: safeMsg,
      hint: 'Atlas ক্লাস্টারের hostname বা SRV রেকর্ড ঠিক আছে কিনা দেখুন।',
    };
  }

  if (
    lower.includes('mongoparseerror') ||
    lower.includes('invalid scheme') ||
    lower.includes('unescaped') ||
    lower.includes('uri')
  ) {
    return {
      cause: 'invalid_uri',
      message: safeMsg,
      hint: 'MONGODB_URI ফরম্যাট ঠিক করুন (mongodb+srv://user:pass@cluster.mongodb.net/sampleTaka)।',
    };
  }

  if (
    lower.includes('server selection') ||
    lower.includes('timed out') ||
    lower.includes('etimedout') ||
    lower.includes('econnrefused') ||
    lower.includes('tlsv1') ||
    lower.includes('ssl') ||
    lower.includes('replicasetnoprimary') ||
    lower.includes('socket')
  ) {
    return {
      cause: 'ip_access_list_or_cluster_paused',
      message: safeMsg,
      hint: 'MongoDB Atlas -> Network Access-এ 0.0.0.0/0 অনুমোদিত আছে কিনা এবং ক্লাস্টারটি Active কিনা দেখুন।',
    };
  }

  return {
    cause: 'unknown',
    message: safeMsg,
    hint: 'Vercel Environment Variables ও MongoDB Atlas সেটিংস যাচাই করে পুনরায় ডিপ্লয় করুন।',
  };
}

function extractDbNameFromUri(uri: string): string | null {
  try {
    const withoutQuery = uri.split('?')[0];
    const schemeIdx = withoutQuery.indexOf('://');
    if (schemeIdx === -1) return null;
    const afterScheme = withoutQuery.slice(schemeIdx + 3);
    const lastAt = afterScheme.lastIndexOf('@');
    const hostAndPath = lastAt !== -1 ? afterScheme.slice(lastAt + 1) : afterScheme;
    const slashIdx = hostAndPath.indexOf('/');
    if (slashIdx === -1) return null;
    const candidate = decodeURIComponent(hostAndPath.slice(slashIdx + 1)).trim();
    return VALID_IDENT_REGEX.test(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

export function getMongoDbName(): string {
  const envName = cleanEnvValue(process.env.MONGODB_DB_NAME);
  if (VALID_IDENT_REGEX.test(envName)) {
    return envName;
  }
  const uriName = extractDbNameFromUri(getMongoUri());
  if (uriName) {
    return uriName;
  }
  return 'sampleTaka';
}

export function getWorkspaceCollectionName(): string {
  const envName = cleanEnvValue(process.env.MONGODB_COLLECTION_NAME);
  return VALID_IDENT_REGEX.test(envName) ? envName : 'collection1';
}

export function isMongoConfigured(): boolean {
  const uri = getMongoUri();
  return uri.startsWith('mongodb://') || uri.startsWith('mongodb+srv://');
}

export function validateWorkspaceId(rawId: unknown): string | null {
  if (typeof rawId !== 'string') return null;
  const trimmed = rawId.trim();
  if (!VALID_ID_REGEX.test(trimmed)) return null;
  return trimmed;
}

function ensureLocalDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function getConfinedLocalFilePath(cleanId: string): string | null {
  const resolved = path.resolve(DATA_DIR, `${cleanId}.json`);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

async function ensureCollectionWithSchema(
  db: Db,
  name: string,
  validator: Record<string, unknown>
): Promise<void> {
  try {
    const existing = await db.listCollections({ name }).toArray();
    if (existing.length === 0) {
      await db.createCollection(name, {
        validator,
        validationLevel: 'moderate',
        validationAction: 'error',
      });
    } else {
      await db.command({
        collMod: name,
        validator,
        validationLevel: 'moderate',
        validationAction: 'error',
      });
    }
  } catch (err) {
    // Restricted DB roles (e.g. readWrite on Vercel Native Atlas Integration) may disallow collMod/validators;
    // collections will still auto-create on upsert without blocking app reads/writes.
    console.warn(
      `Skipping schema setup on ${name}:`,
      redactMongoSecrets(err instanceof Error ? err.message : 'Unknown error')
    );
  }
}

async function safeCreateIndex(
  db: Db,
  collectionName: string,
  keys: Record<string, 1 | -1>,
  options?: { unique?: boolean }
): Promise<void> {
  try {
    await db.collection(collectionName).createIndex(keys, options);
  } catch (err) {
    console.warn(
      `Skipping createIndex on ${collectionName}:`,
      redactMongoSecrets(err instanceof Error ? err.message : 'Unknown error')
    );
  }
}

async function ensureMongoSchemaAndIndexes(db: Db): Promise<void> {
  if (!globalForMongo.__takalogSchemaInitPromise) {
    globalForMongo.__takalogSchemaInitPromise = (async () => {
      const workspaceCollection = getWorkspaceCollectionName();
      await ensureCollectionWithSchema(db, workspaceCollection, buildWorkspaceCollectionValidator());
      await ensureCollectionWithSchema(db, 'transactions', TRANSACTIONS_SCHEMA_VALIDATOR);
      await ensureCollectionWithSchema(db, 'parties', PARTIES_SCHEMA_VALIDATOR);
      await ensureCollectionWithSchema(db, 'alarms', ALARMS_SCHEMA_VALIDATOR);
      await ensureCollectionWithSchema(db, 'settings', SETTINGS_SCHEMA_VALIDATOR);

      await safeCreateIndex(db, workspaceCollection, { workspaceId: 1 }, { unique: true });

      await safeCreateIndex(db, 'transactions', { workspaceId: 1, id: 1 }, { unique: true });
      await safeCreateIndex(db, 'transactions', { workspaceId: 1, date: -1 });

      await safeCreateIndex(db, 'parties', { workspaceId: 1, id: 1 }, { unique: true });
      await safeCreateIndex(db, 'parties', { workspaceId: 1, partyType: 1, dueDate: 1 });

      await safeCreateIndex(db, 'alarms', { workspaceId: 1, id: 1 }, { unique: true });
      await safeCreateIndex(db, 'alarms', { workspaceId: 1, isCompleted: 1, datetime: 1 });

      await safeCreateIndex(db, 'settings', { workspaceId: 1 }, { unique: true });
    })().catch((err) => {
      globalForMongo.__takalogSchemaInitPromise = null;
      console.warn(
        'Schema/index background init warning:',
        redactMongoSecrets(err instanceof Error ? err.message : 'Unknown error')
      );
    });
  }

  await globalForMongo.__takalogSchemaInitPromise;
}

export async function getMongoDb(): Promise<Db | null> {
  const resolved = resolveMongoEnv();
  if (!resolved.normalizedUri) return null;

  if (resolved.hasPlaceholder) {
    throw new Error(
      'MongoDB URI still contains placeholder text (<password> or <db_password>). Replace it with your actual database user password.'
    );
  }

  if (!resolved.normalizedUri.startsWith('mongodb://') && !resolved.normalizedUri.startsWith('mongodb+srv://')) {
    throw new Error('Invalid MongoDB URI scheme. Expected mongodb:// or mongodb+srv://');
  }

  const uri = resolved.normalizedUri;
  if (globalForMongo.__takalogMongoUriSignature !== uri) {
    globalForMongo.__takalogMongoClientPromise = null;
    globalForMongo.__takalogSchemaInitPromise = null;
    globalForMongo.__takalogMongoUriSignature = uri;
  }

  if (!globalForMongo.__takalogMongoClientPromise) {
    const client = new MongoClient(uri, {
      serverSelectionTimeoutMS: 8000,
      connectTimeoutMS: 8000,
      socketTimeoutMS: 15000,
      maxPoolSize: 10,
      minPoolSize: 0,
      retryWrites: true,
    });
    globalForMongo.__takalogMongoClientPromise = client.connect().catch((err) => {
      globalForMongo.__takalogMongoClientPromise = null;
      globalForMongo.__takalogSchemaInitPromise = null;
      throw err;
    });
  }

  const client = await globalForMongo.__takalogMongoClientPromise;
  const db = client.db(getMongoDbName());
  await ensureMongoSchemaAndIndexes(db);
  return db;
}

async function syncNormalizedCollections(db: Db, doc: StoredLedgerDocument): Promise<void> {
  const { workspaceId, transactions, parties, alarms, settings, updatedAt } = doc;

  await db.collection('settings').updateOne(
    { workspaceId },
    { $set: { workspaceId, ...settings, updatedAt } },
    { upsert: true }
  );

  const txCol = db.collection('transactions');
  const txIds = transactions.map((t) => t.id);
  if (transactions.length > 0) {
    await txCol.bulkWrite(
      transactions.map((t) => ({
        updateOne: {
          filter: { workspaceId, id: t.id },
          update: { $set: { workspaceId, ...t, updatedAt } },
          upsert: true,
        },
      }))
    );
  }
  await txCol.deleteMany(
    txIds.length > 0 ? { workspaceId, id: { $nin: txIds } } : { workspaceId }
  );

  const partiesCol = db.collection('parties');
  const partyIds = parties.map((p) => p.id);
  if (parties.length > 0) {
    await partiesCol.bulkWrite(
      parties.map((p) => ({
        updateOne: {
          filter: { workspaceId, id: p.id },
          update: { $set: { workspaceId, ...p, updatedAt } },
          upsert: true,
        },
      }))
    );
  }
  await partiesCol.deleteMany(
    partyIds.length > 0 ? { workspaceId, id: { $nin: partyIds } } : { workspaceId }
  );

  const alarmsCol = db.collection('alarms');
  const alarmIds = alarms.map((a) => a.id);
  if (alarms.length > 0) {
    await alarmsCol.bulkWrite(
      alarms.map((a) => ({
        updateOne: {
          filter: { workspaceId, id: a.id },
          update: { $set: { workspaceId, ...a, updatedAt } },
          upsert: true,
        },
      }))
    );
  }
  await alarmsCol.deleteMany(
    alarmIds.length > 0 ? { workspaceId, id: { $nin: alarmIds } } : { workspaceId }
  );
}

async function getWorkspaceCollection(): Promise<Collection<Document> | null> {
  const db = await getMongoDb();
  if (!db) return null;
  return db.collection(getWorkspaceCollectionName());
}

function readLocalFileLedger(cleanId: string): StoredLedgerDocument | null {
  if (IS_VERCEL) return null;
  const filePath = getConfinedLocalFilePath(cleanId);
  if (!filePath || !fs.existsSync(filePath)) return null;
  const raw = fs.readFileSync(filePath, 'utf-8');
  const parsed = JSON.parse(raw) as Record<string, unknown>;
  return normalizeLedgerDocument(cleanId, parsed, true);
}

function writeLocalFileLedger(cleanId: string, doc: StoredLedgerDocument): void {
  ensureLocalDataDir();
  const filePath = getConfinedLocalFilePath(cleanId);
  if (!filePath) {
    throw new Error('Invalid local ledger file path');
  }
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(doc, null, 2), 'utf-8');
  fs.renameSync(tmpPath, filePath);
}

export async function initializeDatabase(): Promise<{ backend: 'mongodb' | 'local-file' }> {
  if (!isMongoConfigured()) {
    console.log('Database mode: local-file (set MONGODB_URI in Secrets to enable MongoDB)');
    return { backend: 'local-file' };
  }

  try {
    const db = await getMongoDb();
    if (db) {
      console.log(
        `Database connected & schemas initialized: MongoDB (${getMongoDbName()}: ${getWorkspaceCollectionName()}, transactions, parties, alarms, settings)`
      );
      return { backend: 'mongodb' };
    }
  } catch (err) {
    const diag = classifyMongoError(err);
    console.error(
      `MongoDB initialization failed [${diag.cause}]; falling back to local-file store:`,
      diag.message
    );
  }
  return { backend: 'local-file' };
}

export async function checkDatabaseHealth(): Promise<{
  backend: 'mongodb' | 'local-file' | 'unconfigured';
  connected: boolean;
  mongoConfigured: boolean;
  environment: 'vercel' | 'node';
  database: string;
  collections: string[];
  envKeyUsed?: string;
  likelyCause?: MongoDiagnosticCause;
  hint?: string;
  error?: string;
}> {
  const collections = [
    getWorkspaceCollectionName(),
    'transactions',
    'parties',
    'alarms',
    'settings',
  ];
  const resolved = resolveMongoEnv();

  if (resolved.hasPlaceholder) {
    return {
      backend: 'mongodb',
      connected: false,
      mongoConfigured: true,
      environment: IS_VERCEL ? 'vercel' : 'node',
      database: getMongoDbName(),
      collections,
      ...(resolved.envKeyUsed ? { envKeyUsed: resolved.envKeyUsed } : {}),
      likelyCause: 'placeholder_credentials',
      hint: 'MONGODB_URI-তে <password> বা <db_password> বদলে আসল Database User পাসওয়ার্ড বসান।',
      error: 'MongoDB URI contains placeholder credentials (<password>)',
    };
  }

  if (!isMongoConfigured()) {
    if (resolved.envKeyUsed) {
      return {
        backend: 'unconfigured',
        connected: false,
        mongoConfigured: false,
        environment: IS_VERCEL ? 'vercel' : 'node',
        database: getMongoDbName(),
        collections,
        envKeyUsed: resolved.envKeyUsed,
        likelyCause: 'invalid_uri',
        hint: `${resolved.envKeyUsed} ভ্যারিয়েবলটির মান mongodb+srv:// বা mongodb:// দিয়ে শুরু হতে হবে।`,
        error: `${resolved.envKeyUsed} is invalid (must start with mongodb+srv:// or mongodb://)`,
      };
    }

    if (IS_VERCEL) {
      return {
        backend: 'unconfigured',
        connected: false,
        mongoConfigured: false,
        environment: 'vercel',
        database: getMongoDbName(),
        collections,
        likelyCause: 'missing_env_var',
        hint: 'Vercel Project Settings -> Environment Variables-এ MONGODB_URI যোগ করে Redeploy করুন।',
        error: 'MONGODB_URI environment variable is missing in Vercel Project Settings',
      };
    }
    return {
      backend: 'local-file',
      connected: true,
      mongoConfigured: false,
      environment: 'node',
      database: 'local-json',
      collections: ['data/*.json'],
      likelyCause: 'local_fallback',
    };
  }

  try {
    const db = await getMongoDb();
    if (!db) {
      return {
        backend: 'unconfigured',
        connected: false,
        mongoConfigured: false,
        environment: IS_VERCEL ? 'vercel' : 'node',
        database: getMongoDbName(),
        collections,
        likelyCause: 'missing_env_var',
      };
    }
    await db.command({ ping: 1 });
    return {
      backend: 'mongodb',
      connected: true,
      mongoConfigured: true,
      environment: IS_VERCEL ? 'vercel' : 'node',
      database: getMongoDbName(),
      collections,
      ...(resolved.envKeyUsed ? { envKeyUsed: resolved.envKeyUsed } : {}),
      likelyCause: 'ok',
    };
  } catch (err) {
    const diag = classifyMongoError(err);
    return {
      backend: 'mongodb',
      connected: false,
      mongoConfigured: true,
      environment: IS_VERCEL ? 'vercel' : 'node',
      database: getMongoDbName(),
      collections,
      ...(resolved.envKeyUsed ? { envKeyUsed: resolved.envKeyUsed } : {}),
      likelyCause: diag.cause,
      hint: diag.hint,
      error: diag.message,
    };
  }
}

export async function readLedgerFromStore(cleanId: string): Promise<StoredLedgerDocument | null> {
  if (IS_VERCEL && !isMongoConfigured()) {
    throw new Error('MONGODB_URI is not configured properly in Vercel environment variables');
  }

  if (isMongoConfigured()) {
    try {
      const db = await getMongoDb();
      const collection = await getWorkspaceCollection();
      if (db && collection) {
        const doc = await collection.findOne(
          { workspaceId: cleanId },
          { projection: { _id: 0 } }
        );
        if (doc) {
          return normalizeLedgerDocument(cleanId, doc as Record<string, unknown>, true);
        }
        const localDoc = readLocalFileLedger(cleanId);
        if (localDoc) {
          await collection.updateOne(
            { workspaceId: cleanId },
            { $set: localDoc },
            { upsert: true }
          );
          await syncNormalizedCollections(db, localDoc);
          return localDoc;
        }
        return null;
      }
    } catch (err) {
      if (IS_VERCEL) {
        throw err;
      }
      console.error(
        'MongoDB read failed, using local fallback:',
        redactMongoSecrets(err instanceof Error ? err.message : 'Unknown error')
      );
    }
  }

  return readLocalFileLedger(cleanId);
}

export async function saveLedgerToStore(
  cleanId: string,
  payload: Record<string, unknown>
): Promise<{ updatedAt: string; backend: 'mongodb' | 'local-file' }> {
  if (IS_VERCEL && !isMongoConfigured()) {
    throw new Error('MONGODB_URI is not configured properly in Vercel environment variables');
  }

  const normalized = normalizeLedgerDocument(cleanId, payload);

  if (isMongoConfigured()) {
    try {
      const db = await getMongoDb();
      const collection = await getWorkspaceCollection();
      if (db && collection) {
        await collection.updateOne(
          { workspaceId: cleanId },
          { $set: normalized },
          { upsert: true }
        );
        await syncNormalizedCollections(db, normalized);
        return { updatedAt: normalized.updatedAt, backend: 'mongodb' };
      }
    } catch (err) {
      if (IS_VERCEL) {
        throw err;
      }
      console.error(
        'MongoDB write failed, saving to local fallback:',
        redactMongoSecrets(err instanceof Error ? err.message : 'Unknown error')
      );
    }
  }

  writeLocalFileLedger(cleanId, normalized);
  return { updatedAt: normalized.updatedAt, backend: 'local-file' };
}
