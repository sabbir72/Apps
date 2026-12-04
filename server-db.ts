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
const DATA_DIR = path.resolve(__dirname, 'data');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{3,40}$/;
const VALID_IDENT_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;

let cachedClientPromise: Promise<MongoClient> | null = null;
let schemaInitialized = false;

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

export function getMongoDbName(): string {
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

export function getWorkspaceCollectionName(): string {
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

async function ensureCollectionWithSchema(
  db: Db,
  name: string,
  validator: Record<string, unknown>
): Promise<void> {
  const existing = await db.listCollections({ name }).toArray();
  if (existing.length === 0) {
    await db.createCollection(name, {
      validator,
      validationLevel: 'moderate',
      validationAction: 'error',
    });
  } else {
    try {
      await db.command({
        collMod: name,
        validator,
        validationLevel: 'moderate',
        validationAction: 'error',
      });
    } catch (err) {
      console.warn(
        `Skipping collMod on ${name}:`,
        err instanceof Error ? err.message : 'Unknown error'
      );
    }
  }
}

async function ensureMongoSchemaAndIndexes(db: Db): Promise<void> {
  if (schemaInitialized) return;

  const workspaceCollection = getWorkspaceCollectionName();
  await ensureCollectionWithSchema(db, workspaceCollection, buildWorkspaceCollectionValidator());
  await ensureCollectionWithSchema(db, 'transactions', TRANSACTIONS_SCHEMA_VALIDATOR);
  await ensureCollectionWithSchema(db, 'parties', PARTIES_SCHEMA_VALIDATOR);
  await ensureCollectionWithSchema(db, 'alarms', ALARMS_SCHEMA_VALIDATOR);
  await ensureCollectionWithSchema(db, 'settings', SETTINGS_SCHEMA_VALIDATOR);

  await db.collection(workspaceCollection).createIndex({ workspaceId: 1 }, { unique: true });

  await db.collection('transactions').createIndex({ workspaceId: 1, id: 1 }, { unique: true });
  await db.collection('transactions').createIndex({ workspaceId: 1, date: -1 });

  await db.collection('parties').createIndex({ workspaceId: 1, id: 1 }, { unique: true });
  await db.collection('parties').createIndex({ workspaceId: 1, partyType: 1, dueDate: 1 });

  await db.collection('alarms').createIndex({ workspaceId: 1, id: 1 }, { unique: true });
  await db.collection('alarms').createIndex({ workspaceId: 1, isCompleted: 1, datetime: 1 });

  await db.collection('settings').createIndex({ workspaceId: 1 }, { unique: true });

  schemaInitialized = true;
}

async function getMongoDb(): Promise<Db | null> {
  if (!isMongoConfigured()) return null;

  const uri = getMongoUri();
  if (!cachedClientPromise) {
    const client = new MongoClient(uri, {
      serverSelectionTimeoutMS: 5000,
      maxPoolSize: 10,
    });
    cachedClientPromise = client.connect().catch((err) => {
      cachedClientPromise = null;
      schemaInitialized = false;
      throw err;
    });
  }

  const client = await cachedClientPromise;
  const db = client.db(getMongoDbName());
  await ensureMongoSchemaAndIndexes(db);
  return db;
}

async function syncNormalizedCollections(db: Db, doc: StoredLedgerDocument): Promise<void> {
  const { workspaceId, transactions, parties, alarms, settings, updatedAt } = doc;

  // 1. Settings collection (1 document per workspace)
  await db.collection('settings').updateOne(
    { workspaceId },
    { $set: { workspaceId, ...settings, updatedAt } },
    { upsert: true }
  );

  // 2. Transactions collection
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

  // 3. Parties collection (creditors & debtors + person-wise history)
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

  // 4. Alarms collection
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
  const filePath = getConfinedLocalFilePath(cleanId);
  if (!filePath || !fs.existsSync(filePath)) return null;
  const raw = fs.readFileSync(filePath, 'utf-8');
  const parsed = JSON.parse(raw) as Record<string, unknown>;
  return normalizeLedgerDocument(cleanId, parsed, true);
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
    const db = await getMongoDb();
    if (db) {
      console.log(
        `Database connected & schemas initialized: MongoDB (${getMongoDbName()}: ${getWorkspaceCollectionName()}, transactions, parties, alarms, settings)`
      );
      return { backend: 'mongodb' };
    }
  } catch (err) {
    console.error(
      'MongoDB initialization failed; falling back to local-file store:',
      err instanceof Error ? err.message : 'Unknown error'
    );
  }
  return { backend: 'local-file' };
}

export async function checkDatabaseHealth(): Promise<{
  backend: 'mongodb' | 'local-file';
  connected: boolean;
  database: string;
  collections: string[];
}> {
  const collections = [
    getWorkspaceCollectionName(),
    'transactions',
    'parties',
    'alarms',
    'settings',
  ];

  if (!isMongoConfigured()) {
    return {
      backend: 'local-file',
      connected: true,
      database: 'local-json',
      collections: ['data/*.json'],
    };
  }

  try {
    const db = await getMongoDb();
    if (!db) {
      return {
        backend: 'local-file',
        connected: true,
        database: 'local-json',
        collections: ['data/*.json'],
      };
    }
    await db.command({ ping: 1 });
    return {
      backend: 'mongodb',
      connected: true,
      database: getMongoDbName(),
      collections,
    };
  } catch {
    return {
      backend: 'mongodb',
      connected: false,
      database: getMongoDbName(),
      collections,
    };
  }
}

export async function readLedgerFromStore(cleanId: string): Promise<StoredLedgerDocument | null> {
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
      console.error(
        'MongoDB write failed, saving to local fallback:',
        err instanceof Error ? err.message : 'Unknown error'
      );
    }
  }

  writeLocalFileLedger(cleanId, normalized);
  return { updatedAt: normalized.updatedAt, backend: 'local-file' };
}
