import type { IncomingMessage, ServerResponse } from 'node:http';
import app from '../server';

export const config = {
  api: {
    bodyParser: false,
  },
};

export default function handler(
  req: IncomingMessage & { url?: string },
  res: ServerResponse
) {
  if (req.url && req.url.startsWith('/api/index')) {
    const parsed = new URL(req.url, 'http://localhost');
    const subpath = parsed.searchParams.get('__path');
    if (subpath !== null) {
      parsed.searchParams.delete('__path');
      const qs = parsed.searchParams.toString();
      req.url = `/api/${subpath}${qs ? `?${qs}` : ''}`;
    }
  }
  return app(req as any, res as any);
}
