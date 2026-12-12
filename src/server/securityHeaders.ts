/**
 * Baseline security headers applied to every API and HTML response.
 *
 * Mounted after the HTTPS redirect (so a plaintext downgrade never receives
 * application content) and before any route, body parser or state change.
 *
 * `Permissions-Policy` deliberately allows the application's own origin to use
 * the camera and microphone: the web app opens the camera for the host QR
 * scanner (`getUserMedia`) and the microphone for Web Speech recognition.
 * An empty allowlist such as `camera=()` disables the feature for *every*
 * origin, including self, so those live features would fail with
 * `NotAllowedError`. Restricting the features to `self` keeps third-party
 * frames blocked without breaking them.
 *
 * HSTS is emitted only in production and only when the request actually
 * arrived over TLS — directly (`req.secure`) or through a proxy that says
 * `x-forwarded-proto: https`. A plaintext response never carries HSTS, where
 * browsers ignore it anyway and it would only be misleading.
 */
import type { NextFunction, Request, Response } from 'express';

export const CONTENT_SECURITY_POLICY = "frame-ancestors 'self'; object-src 'none'; base-uri 'self'; form-action 'self'";
export const PERMISSIONS_POLICY = 'camera=(self), microphone=(self), geolocation=(self)';
export const STRICT_TRANSPORT_SECURITY = 'max-age=31536000; includeSubDomains';

export interface SecurityHeaderOptions {
  /** Defaults to `process.env.NODE_ENV`; injected in tests. */
  nodeEnv?: string;
}

/** True when the request reached us over TLS, directly or via the proxy header. */
export function requestIsHttps(req: Pick<Request, 'secure' | 'headers'>): boolean {
  if (req.secure) return true;
  const raw = req.headers['x-forwarded-proto'];
  const first = Array.isArray(raw) ? raw[0] : raw;
  return String(first ?? '')
    .split(',')[0]
    .trim()
    .toLowerCase() === 'https';
}

export function createSecurityHeadersMiddleware(options: SecurityHeaderOptions = {}) {
  const nodeEnv = options.nodeEnv ?? process.env.NODE_ENV ?? '';

  return function securityHeaders(req: Request, res: Response, next: NextFunction): void {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', PERMISSIONS_POLICY);
    res.setHeader('Content-Security-Policy', CONTENT_SECURITY_POLICY);
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    if (nodeEnv === 'production' && requestIsHttps(req)) {
      res.setHeader('Strict-Transport-Security', STRICT_TRANSPORT_SECURITY);
    }
    next();
  };
}
