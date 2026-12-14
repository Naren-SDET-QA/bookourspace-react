import { gzipSync } from 'node:zlib';
import type { NextFunction, Request, Response } from 'express';

/**
 * Gzip JSON/text API responses above a threshold when the client accepts gzip.
 * Compression is transport-only: it never caches or changes response semantics,
 * and private/no-store headers are untouched.
 */
export function apiCompression(req: Request, res: Response, next: NextFunction): void {
  if (!String(req.path || '').toLowerCase().startsWith('/api/')) return next();
  const accepted = String(req.headers['accept-encoding'] || '').toLowerCase();
  if (!/\bgzip\b/.test(accepted) || req.method === 'HEAD') return next();

  const originalSend = res.send.bind(res);
  res.send = ((body?: any) => {
    try {
      if (
        typeof body === 'string'
        && body.length >= 1024
        && !res.getHeader('Content-Encoding')
        && !res.getHeader('content-encoding')
      ) {
        const type = String(res.getHeader('Content-Type') || '');
        if (/json|text\/plain|javascript|xml/i.test(type) || type === '') {
          const compressed = gzipSync(Buffer.from(body, 'utf8'), { level: 4 });
          res.setHeader('Content-Encoding', 'gzip');
          res.setHeader('Vary', 'Accept-Encoding');
          res.removeHeader('Content-Length');
          return originalSend(compressed);
        }
      }
    } catch {
      // Compression is an optimization; never break the response on failure.
    }
    return originalSend(body);
  }) as Response['send'];
  next();
}
