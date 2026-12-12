import type { NextFunction, Request, Response } from 'express';

/** Default every API response to non-cacheable; public read routes must opt in explicitly. */
export function apiNoStoreByDefault(req: Request, res: Response, next: NextFunction): void {
  // Compare case-insensitively: Express routing is case-insensitive, so
  // `/API/...` is still an API response and must never be cached.
  if (req.path.toLowerCase().startsWith('/api/')) res.setHeader('Cache-Control', 'no-store');
  next();
}
