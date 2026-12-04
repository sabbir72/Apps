import type { IncomingMessage, ServerResponse } from 'http';
import { checkDatabaseHealth, redactMongoSecrets } from '../server-db.ts';

interface VercelResponse extends ServerResponse {
  status: (code: number) => VercelResponse;
  json: (body: unknown) => void;
}

export default async function handler(_req: IncomingMessage, res: VercelResponse): Promise<void> {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  try {
    const db = await checkDatabaseHealth();
    res.status(db.connected ? 200 : 503).json({
      ok: db.connected,
      backend: db.backend,
      mongoConfigured: db.mongoConfigured,
      environment: db.environment,
      database: db.database,
      collections: db.collections,
      ...(db.envKeyUsed ? { envKeyUsed: db.envKeyUsed } : {}),
      ...(db.likelyCause ? { likelyCause: db.likelyCause } : {}),
      ...(db.hint ? { hint: db.hint } : {}),
      ...(db.error ? { error: db.error } : {}),
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({
      ok: false,
      error: redactMongoSecrets(err instanceof Error ? err.message : 'Health check failed'),
    });
  }
}
