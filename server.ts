import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  checkDatabaseHealth,
  classifyMongoError,
  initializeDatabase,
  readLedgerFromStore,
  saveLedgerToStore,
} from './server-db.ts';
import { getAuthenticatedUser, handleAuthAction } from './server-auth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '2mb' }));
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    next();
  });

  await initializeDatabase();

  app.all('/api/auth/:action', async (req, res) => {
    await handleAuthAction(req, res, req.params.action);
  });

  const requireUserId = async (req: express.Request, res: express.Response) => {
    try {
      const user = await getAuthenticatedUser(req);
      if (!user) {
        res.status(401).json({ error: 'হিসাব দেখতে লগইন করুন।' });
        return null;
      }
      return user.id;
    } catch {
      res.status(503).json({ error: 'Authentication service সাময়িকভাবে পাওয়া যাচ্ছে না।' });
      return null;
    }
  };

  app.get('/api/health', async (_req, res) => {
    const db = await checkDatabaseHealth();
    res.json({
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
  });

  app.get('/api/ledger/:id', async (req, res) => {
    const cleanId = await requireUserId(req, res);
    if (!cleanId) return;

    try {
      const data = await readLedgerFromStore(cleanId);
      if (!data) {
        res.json({ exists: false, data: null });
        return;
      }
      res.json({ exists: true, data });
    } catch (err) {
      const diag = classifyMongoError(err);
      console.error(`Failed to read ledger [${diag.cause}]:`, diag.message);
      res.status(500).json({
        error: 'ডেটা লোড করতে সমস্যা হয়েছে',
        likelyCause: diag.cause,
        hint: diag.hint,
      });
    }
  });

  app.put('/api/ledger/:id', async (req, res) => {
    const cleanId = await requireUserId(req, res);
    if (!cleanId) return;

    const payload = req.body;
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      res.status(400).json({ error: 'অবৈধ ডেটা ফরম্যাট' });
      return;
    }

    try {
      const result = await saveLedgerToStore(cleanId, payload as Record<string, unknown>);
      res.json({ ok: true, updatedAt: result.updatedAt, backend: result.backend });
    } catch (err) {
      const diag = classifyMongoError(err);
      console.error(`Failed to save ledger [${diag.cause}]:`, diag.message);
      res.status(500).json({
        error: 'ডেটা সংরক্ষণ করতে সমস্যা হয়েছে',
        likelyCause: diag.cause,
        hint: diag.hint,
      });
    }
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err instanceof Error ? err.message : 'Unknown error');
  process.exit(1);
});
