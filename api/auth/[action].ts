import type { IncomingMessage, ServerResponse } from 'http';
import { handleAuthAction } from '../../server-auth.ts';

interface AuthVercelRequest extends IncomingMessage {
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface AuthVercelResponse extends ServerResponse {
  status(code: number): AuthVercelResponse;
  json(body: unknown): void;
}

export default async function handler(
  req: AuthVercelRequest,
  res: AuthVercelResponse
): Promise<void> {
  const action = req.query?.action;
  if (typeof action !== 'string') {
    res.setHeader('Cache-Control', 'no-store');
    res.status(404).json({ error: 'এন্ডপয়েন্ট পাওয়া যায়নি।' });
    return;
  }
  await handleAuthAction(req, res, action);
}