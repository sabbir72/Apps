import type { IncomingMessage, ServerResponse } from 'http';
import {
  classifyMongoError,
  readLedgerFromStore,
  saveLedgerToStore,
} from '../../server-db.ts';
import { getAuthenticatedUser } from '../../server-auth.ts';

interface VercelRequest extends IncomingMessage {
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface VercelResponse extends ServerResponse {
  status: (code: number) => VercelResponse;
  json: (body: unknown) => void;
}

async function parseJsonBody(req: VercelRequest): Promise<unknown> {
  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      return JSON.parse(req.body);
    }
    return req.body;
  }

  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf-8');
  return raw ? JSON.parse(raw) : null;
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');

  let user;
  try {
    user = await getAuthenticatedUser(req);
  } catch {
    res.status(503).json({ error: 'Authentication service সাময়িকভাবে পাওয়া যাচ্ছে না।' });
    return;
  }
  if (!user) {
    res.status(401).json({ error: 'হিসাব দেখতে লগইন করুন।' });
    return;
  }
  const cleanId = user.id;

  if (req.method === 'GET') {
    try {
      const data = await readLedgerFromStore(cleanId);
      if (!data) {
        res.status(200).json({ exists: false, data: null });
        return;
      }
      res.status(200).json({ exists: true, data });
      return;
    } catch (err) {
      const diag = classifyMongoError(err);
      console.error(`Vercel GET ledger failed [${diag.cause}]:`, diag.message);
      res.status(503).json({
        error: 'ডেটা লোড করতে সমস্যা হয়েছে',
        likelyCause: diag.cause,
        hint: diag.hint,
        detail: diag.message,
      });
      return;
    }
  }

  if (req.method === 'PUT' || req.method === 'POST') {
    let payload: unknown;
    try {
      payload = await parseJsonBody(req);
    } catch {
      res.status(400).json({ error: 'অবৈধ JSON ফরম্যাট' });
      return;
    }

    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      res.status(400).json({ error: 'অবৈধ ডেটা ফরম্যাট' });
      return;
    }

    try {
      const result = await saveLedgerToStore(cleanId, payload as Record<string, unknown>);
      res.status(200).json({ ok: true, updatedAt: result.updatedAt, backend: result.backend });
      return;
    } catch (err) {
      const diag = classifyMongoError(err);
      console.error(`Vercel PUT ledger failed [${diag.cause}]:`, diag.message);
      res.status(503).json({
        error: 'ডেটা সংরক্ষণ করতে সমস্যা হয়েছে',
        likelyCause: diag.cause,
        hint: diag.hint,
        detail: diag.message,
      });
      return;
    }
  }

  res.status(405).json({ error: 'Method not allowed' });
}
