import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, 'data');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{3,40}$/;

function getLedgerPath(id: string): string | null {
  if (!VALID_ID_REGEX.test(id)) return null;
  return path.join(DATA_DIR, `${id}.json`);
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  app.get('/api/ledger/:id', (req, res) => {
    const filePath = getLedgerPath(req.params.id);
    if (!filePath) {
      res.status(400).json({ error: 'অবৈধ হিসাব আইডি (Invalid workspace ID)' });
      return;
    }

    try {
      if (!fs.existsSync(filePath)) {
        res.json({ exists: false, data: null });
        return;
      }
      const raw = fs.readFileSync(filePath, 'utf-8');
      const parsed = JSON.parse(raw);
      res.json({ exists: true, data: parsed });
    } catch (err) {
      console.error('Failed to read ledger:', err);
      res.status(500).json({ error: 'ডেটা লোড করতে সমস্যা হয়েছে' });
    }
  });

  app.put('/api/ledger/:id', (req, res) => {
    const filePath = getLedgerPath(req.params.id);
    if (!filePath) {
      res.status(400).json({ error: 'অবৈধ হিসাব আইডি (Invalid workspace ID)' });
      return;
    }

    const payload = req.body;
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      res.status(400).json({ error: 'অবৈধ ডেটা ফরম্যাট' });
      return;
    }

    try {
      const toSave = {
        ...payload,
        updatedAt: new Date().toISOString(),
      };
      const tmpPath = `${filePath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(toSave, null, 2), 'utf-8');
      fs.renameSync(tmpPath, filePath);
      res.json({ ok: true, updatedAt: toSave.updatedAt });
    } catch (err) {
      console.error('Failed to save ledger:', err);
      res.status(500).json({ error: 'ডেটা সংরক্ষণ করতে সমস্যা হয়েছে' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
