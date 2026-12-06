/**
 * Production HTTPS enforcement for the API.
 *
 * The public edge is expected to terminate TLS and forward the original scheme
 * in `x-forwarded-proto`. If that header explicitly says `http`, the request is
 * a plaintext downgrade and must not be served: redirect it to the canonical
 * HTTPS origin (308 preserves method/body semantics). Health probes are exempt
 * because they are process-liveness checks that may arrive without TLS.
 *
 * Failure mode is closed: in production, an explicit `http` request with an
 * unusable `APP_URL` is refused rather than served insecurely. Requests without
 * an `x-forwarded-proto` header are left alone (local probes, same-process
 * tools) and never silently trusted as HTTPS for HSTS — that is handled by the
 * existing security-header middleware.
 */
import type { NextFunction, Request, Response } from 'express';
import { parseCanonicalHttpsOrigin } from './canonicalAppUrl';

export const HEALTH_PROBE_PATHS: ReadonlySet<string> = new Set([
  '/health',
  '/health/live',
  '/health/ready',
  '/api/health',
  '/api/health/live',
  '/api/ready',
  '/api/live',
  '/live',
]);

export interface HttpsRedirectOptions {
  appUrl?: string;
  nodeEnv?: string;
}

function firstForwardedProto(req: Request): string {
  const raw = req.headers['x-forwarded-proto'];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return String(value ?? '')
    .split(',')[0]
    .trim()
    .toLowerCase();
}

/** Canonical HTTPS origin from APP_URL, or null when it is missing/invalid. */
export function httpsOrigin(appUrl: string | undefined): string | null {
  return parseCanonicalHttpsOrigin(appUrl);
}

/**
 * Express middleware. Enabled only when NODE_ENV is production; a no-op
 * elsewhere so local development and the test suite are unaffected.
 */
export function createHttpsRedirectMiddleware(options: HttpsRedirectOptions = {}) {
  const nodeEnv = options.nodeEnv ?? process.env.NODE_ENV ?? '';
  const appUrl = options.appUrl ?? process.env.APP_URL;
  const enabled = nodeEnv === 'production';

  return function httpsRedirect(req: Request, res: Response, next: NextFunction): void {
    if (!enabled) {
      next();
      return;
    }
    if (req.secure) {
      next();
      return;
    }
    if (firstForwardedProto(req) !== 'http') {
      next();
      return;
    }
    if (HEALTH_PROBE_PATHS.has(req.path)) {
      next();
      return;
    }

    const origin = httpsOrigin(appUrl);
    if (!origin) {
      // Fail closed: never serve an explicit plaintext request insecurely when
      // the canonical HTTPS origin is unknown.
      res.status(500).json({ ok: false, error: 'HTTPS_REDIRECT_UNAVAILABLE' });
      return;
    }
    res.status(308).setHeader('Location', `${origin}${req.originalUrl || req.url}`);
    res.end();
  };
}
