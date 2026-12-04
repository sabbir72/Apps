import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { MongoClient, type Collection, type Document } from 'mongodb';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, 'data');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{3,40}$/;
const VALID_IDENT_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;

export interface StoredLedgerDocument {
  workspaceId: string;
  transactions: unknown[];
  parties: unknown[];
  alarms: unknown[];
  settings: Record<string, unknown>;
  updatedAt: string;
}

let cachedClientPromise: Promise<MongoClient> | null = null;
let indexInitialized = false;

function getMongoUri(): string {
  return (process.env.MONGODB_URI || '').trim();
}

function extractDbNameFromUri(uri: string): string | null {
  try {
    const withoutQuery = uri.split('?')[0];
    const schemeIdx = withoutQuery.indexOf('://');
    if (schemeIdx === -1) return null;
    const afterScheme = withoutQuery.slice(schemeIdx + 3);
    const slashIdx = afterScheme.indexOf('/');
    if (slashIdx === -1) return null;
    const candidate = decodeURIComponent(afterScheme.slice(slashIdx + 1)).trim();
    return VALID_IDENT_REGEX.test(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

function getMongoDbName(): string {
  const envName = (process.env.MONGODB_DB_NAME || '').trim();
  if (VALID_IDENT_REGEX.test(envName)) {
    return envName;
  }
  const uriName = extractDbNameFromUri(getMongoUri());
  if (uriName) {
    return uriName;
  }
  return 'sampleTaka';
}

function getMongoCollectionName(): string {
  const envName = (process.env.MONGODB_COLLECTION_NAME || '').trim();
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

function getConfinedLocalFilePath(cleanId: string): string | null {
  const resolved = path.resolve(DATA_DIR, `${cleanId}.json`);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

function sanitizeValue(value: unknown, depth = 0): unknown {
  if (depth > 8) return null;
  if (value === null || value === undefined) return value;
  const t = typeof value;
  if (t === 'string' || t === 'number' || t === 'boolean') return value;
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item, depth + 1));
  }
  if (t === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (
        key.startsWith('$') ||
        key.includes('.') ||
        key === '_id' ||
        key === '__proto__' ||
        key === 'constructor'
      ) {
        continue;
      }
      out[key] = sanitizeValue(val, depth + 1);
    }
    return out;
  }
  return null;
}

export function sanitizeLedgerPayload(
  cleanId: string,
  payload: Record<string, unknown>,
  preserveUpdatedAt = false
): StoredLedgerDocument {
  const rawTransactions = Array.isArray(payload.transactions) ? payload.transactions : [];
  const rawParties = Array.isArray(payload.parties) ? payload.parties : [];
  const rawAlarms = Array.isArray(payload.alarms) ? payload.alarms : [];
  const rawSettings =
    payload.settings && typeof payload.settings === 'object' && !Array.isArray(payload.settings)
      ? (payload.settings as Record<string, unknown>)
      : {};
  const existingUpdatedAt =
    preserveUpdatedAt && typeof payload.updatedAt === 'string' && payload.updatedAt
      ? payload.updatedAt
      : new Date().toISOString();

  return {
    workspaceId: cleanId,
    transactions: sanitizeValue(rawTransactions) as unknown[],
    parties: sanitizeValue(rawParties) as unknown[],
    alarms: sanitizeValue(rawAlarms) as unknown[],
    settings: sanitizeValue(rawSettings) as Record<string, unknown>,
    updatedAt: existingUpdatedAt,
  };
}

async function getLedgersCollection(): Promise<Collection<Document> | null> {
  if (!isMongoConfigured()) return null;

  const uri = getMongoUri();
  if (!cachedClientPromise) {
    const client = new MongoClient(uri, {
      serverSelectionTimeoutMS: 5000,
      maxPoolSize: 10,
    });
    cachedClientPromise = client.connect().catch((err) => {
      cachedClientPromise = null;
      indexInitialized = false;
      throw err;
    });
  }

  const client = await cachedClientPromise;
  const db = client.db(getMongoDbName());
  const collection = db.collection(getMongoCollectionName());

  if (!indexInitialized) {
    await collection.createIndex({ workspaceId: 1 }, { unique: true });
    indexInitialized = true;
  }

  return collection;
}

function readLocalFileLedger(cleanId: string): StoredLedgerDocument | null {
  const filePath = getConfinedLocalFilePath(cleanId);
  if (!filePath || !fs.existsSync(filePath)) return null;
  const raw = fs.readFileSync(filePath, 'utf-8');
  const parsed = JSON.parse(raw) as Record<string, unknown>;
  return sanitizeLedgerPayload(cleanId, parsed, true);
}

function writeLocalFileLedger(cleanId: string, doc: StoredLedgerDocument): void {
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
    const col = await getLedgersCollection();
    if (col) {
      console.log(
        `Database connected: MongoDB (${getMongoDbName()}.${getMongoCollectionName()})`
      );
      return { backend: 'mongodb' };
    }
  } catch (err) {
    console.error(
      'MongoDB connection failed during startup; falling back to local-file store:',
      err instanceof Error ? err.message : 'Unknown error'
    );
  }
  return { backend: 'local-file' };
}

export async function checkDatabaseHealth(): Promise<{
  backend: 'mongodb' | 'local-file';
  connected: boolean;
}> {
  if (!isMongoConfigured()) {
    return { backend: 'local-file', connected: true };
  }

  try {
    const col = await getLedgersCollection();
    if (!col) return { backend: 'local-file', connected: true };
    const client = await cachedClientPromise;
    await client?.db(getMongoDbName()).command({ ping: 1 });
    return { backend: 'mongodb', connected: true };
  } catch {
    return { backend: 'mongodb', connected: false };
  }
}

export async function readLedgerFromStore(cleanId: string): Promise<StoredLedgerDocument | null> {
  if (isMongoConfigured()) {
    try {
      const collection = await getLedgersCollection();
      if (collection) {
        const doc = await collection.findOne(
          { workspaceId: cleanId },
          { projection: { _id: 0 } }
        );
        if (doc) {
          return sanitizeLedgerPayload(cleanId, doc as Record<string, unknown>, true);
        }
        const localDoc = readLocalFileLedger(cleanId);
        if (localDoc) {
          await collection.updateOne(
            { workspaceId: cleanId },
            { $set: localDoc },
            { upsert: true }
          );
          return localDoc;
        }
        return null;
      }
    } catch (err) {
      console.error(
        'MongoDB read failed, using local fallback:',
        err instanceof Error ? err.message : 'Unknown error'
      );
    }
  }

  return readLocalFileLedger(cleanId);
}

export async function saveLedgerToStore(
  cleanId: string,
  payload: Record<string, unknown>
): Promise<{ updatedAt: string; backend: 'mongodb' | 'local-file' }> {
  const sanitized = sanitizeLedgerPayload(cleanId, payload);

  if (isMongoConfigured()) {
    try {
      const collection = await getLedgersCollection();
      if (collection) {
        await collection.updateOne(
          { workspaceId: cleanId },
          { $set: sanitized },
          { upsert: true }
        );
        return { updatedAt: sanitized.updatedAt, backend: 'mongodb' };
      }
    } catch (err) {
      console.error(
        'MongoDB write failed, saving to local fallback:',
        err instanceof Error ? err.message : 'Unknown error'
      );
    }
  }

  writeLocalFileLedger(cleanId, sanitized);
  return { updatedAt: sanitized.updatedAt, backend: 'local-file' };
}
