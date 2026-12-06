import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import type { NextFunction, Request, Response } from 'express';

/**
 * Production static-asset delivery helpers.
 *
 * The built bundle is served by `express.static`, which does not compress.
 * Without these helpers the browser downloads ~1 MB of raw JavaScript and CSS
 * on a cold visit. This module adds gzip (Node's built-in zlib, no new
 * dependency) with a small bounded cache, and keeps the Cache-Control policy in
 * one place so the compressed and uncompressed paths cannot drift apart.
 */

/** Hashed build output: safe to cache for a year. */
const HASHED_ASSET = /^assets\/.*-[a-z0-9_-]{8,}\.[a-z0-9]+$/i;

/** Public, unhashed files: revalidate daily, allow stale serving while doing so. */
const PUBLIC_FILE_CACHE = 'public, max-age=86400, stale-while-revalidate=604800';

export function cacheControlFor(relativePath: string): string {
  const normalized = relativePath.split(path.sep).join('/');
  if (path.basename(normalized) === 'index.html') return 'no-cache';
  if (HASHED_ASSET.test(normalized)) return 'public, max-age=31536000, immutable';
  return PUBLIC_FILE_CACHE;
}

const CONTENT_TYPES: Record<string, string> = {
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

/** Text assets worth compressing; images and fonts are already compressed. */
const COMPRESSIBLE_EXTENSIONS = new Set(Object.keys(CONTENT_TYPES));

/** Extensions that can only ever name a static file. A route like
 * `/venues/example.test` uses an unknown extension and still belongs to the SPA,
 * while `/assets/missing.png` is a broken asset reference. */
const ASSET_EXTENSIONS = new Set([
  ...COMPRESSIBLE_EXTENSIONS,
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.ico', '.bmp',
  '.woff', '.woff2', '.ttf', '.otf', '.eot',
  '.mp4', '.webm', '.mp3', '.wav', '.ogg', '.pdf', '.wasm', '.zip',
]);

/** Check if a path has a recognized asset extension. Used by the SPA fallback to
 * distinguish between client routes containing dots (e.g. /venues/4.5-star,
 * /venues/example.test) and actual asset paths (e.g. /assets/missing.js). */
export function assetHasExtension(filePath: string): boolean {
  return ASSET_EXTENSIONS.has(path.extname(filePath).toLowerCase());
}

const MIN_COMPRESS_BYTES = 1024;
const MAX_CACHE_BYTES = 24 * 1024 * 1024;
const MAX_CACHE_ENTRIES = 200;

type CacheEntry = { body: Buffer };

const cache = new Map<string, CacheEntry>();
let cacheBytes = 0;

function remember(cacheKey: string, entry: CacheEntry) {
  while (cache.size >= MAX_CACHE_ENTRIES || cacheBytes + entry.body.length > MAX_CACHE_BYTES) {
    const oldest = cache.keys().next();
    if (oldest.done) break;
    const evicted = cache.get(oldest.value);
    cache.delete(oldest.value);
    cacheBytes -= evicted?.body.length ?? 0;
  }
  cacheBytes += entry.body.length;
  cache.set(cacheKey, entry);
}

/** Gzip a source buffer once per distinct content, keyed by its ETag so a file
 * rewritten in place (even with its mtime preserved) never serves stale bytes. */
function compressedBody(cacheKey: string, source: Buffer): Buffer {
  const cached = cache.get(cacheKey);
  if (cached) return cached.body;
  const body = zlib.gzipSync(source, { level: 6 });
  remember(cacheKey, { body });
  return body;
}

/** Parse the Accept-Encoding header respecting quality values (q=0..1) per RFC 7231. */
function parseAcceptEncoding(header: string): { encoding: string; q: number }[] {
  if (!header) return [];
  const tokens = header.split(',');
  return tokens.map((t) => {
    const match = t.match(/^\s*(\*|[a-z0-9-]+\/?[a-z0-9-]*)\s*(?:;\s*q=([01](?:\.\d{1,3})?)?)?\s*$/i);
    if (!match) return { encoding: t.trim(), q: 1 };
    const encoding = match[1].toLowerCase();
    const q = match[2] !== undefined ? Math.max(0, Math.min(1, parseFloat(match[2]))) : 1;
    return { encoding, q };
  });
}

/** Strong ETag derived from the served bytes, so a revalidated response can
 * never describe different content. The encoding is part of the tag because
 * the gzip and identity representations are different octet sequences. */
function etagForContent(source: Buffer, encoding: 'gzip' | 'identity' = 'identity'): string {
  const digest = crypto.createHash('sha1').update(source).digest('base64url');
  return '"' + digest + (encoding === 'gzip' ? '-gzip' : '') + '"';
}

/** RFC 7232 If-None-Match: `*` matches any current representation, and list
 * members use weak comparison, so `W/"tag"` matches the strong `"tag"`. */
function ifNoneMatchMatches(header: string, etag: string): boolean {
  const opaque = (value: string) => value.trim().replace(/^W\//, '');
  const target = opaque(etag);
  return header
    .split(',')
    .map((token) => token.trim())
    .filter(Boolean)
    .some((token) => token === '*' || opaque(token) === target);
}

/** True when the build root holds a compressible asset this middleware serves
 * itself, i.e. one where its own Content-Encoding/ETag policy applies. */
function isServedCompressedAsset(rootPath: string, urlPath: string): { filePath: string; stat: fs.Stats } | null {
  const filePath = resolveInsideRoot(rootPath, urlPath);
  if (!filePath || !assetHasExtension(filePath)) return null;
  if (!COMPRESSIBLE_EXTENSIONS.has(path.extname(filePath).toLowerCase())) return null;
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile() || stat.size < MIN_COMPRESS_BYTES) return null;
    return { filePath, stat };
  } catch {
    return null;
  }
}

/** Serve compressible static text assets (>= 1 KB) with a strong content-hash
 * ETag per representation. Gzip is preferred when accepted; identity is also
 * served here so its validator follows content, not express.static's size+mtime
 * heuristic. Everything else falls through to `express.static`.
 */
export function staticCompression(root: string) {
  const rootPath = path.resolve(root);

  return function compressionMiddleware(req: Request, res: Response, next: NextFunction) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();

    // Never compress an API response here: those routes set their own policy.
    if (req.path.startsWith('/api/')) return next();

    const encoding = negotiateStaticEncoding(String(req.headers['accept-encoding'] ?? ''));

    // Conditional GET / 304 Not Modified support. Compressible assets served by
    // this middleware get a strong content-hash validator per representation, so
    // a same-size rewrite with preserved mtime still invalidates stale caches.
    if (req.headers['if-none-match'] && (encoding === 'gzip' || encoding === 'identity')) {
      const asset = isServedCompressedAsset(rootPath, req.path);
      if (asset) {
        try {
          const etag = etagForContent(fs.readFileSync(asset.filePath), encoding);
          if (ifNoneMatchMatches(String(req.headers['if-none-match']), etag)) {
            // A 304 repeats the validator and the headers that would describe
            // the cached representation's freshness.
            res.setHeader('ETag', etag);
            res.setHeader('Vary', 'Accept-Encoding');
            res.setHeader('Cache-Control', cacheControlFor(path.relative(rootPath, asset.filePath)));
            res.setHeader('Last-Modified', asset.stat.mtime.toUTCString());
            res.statusCode = 304;
            res.end();
            return;
          }
        } catch {
          // If the file cannot be read, continue to normal handling.
        }
      }
    }

    if (encoding === 'unacceptable') {
      // Nothing the client accepts can describe this asset, so refuse rather
      // than send an encoding it explicitly excluded.
      const asset = isServedCompressedAsset(rootPath, req.path);
      if (asset) {
        res.setHeader('Vary', 'Accept-Encoding');
        res.setHeader('Cache-Control', cacheControlFor(path.relative(rootPath, asset.filePath)));
        res.status(406).type('text/plain').send('No acceptable encoding for this asset.');
        return;
      }
      return next();
    }

    const filePath = resolveInsideRoot(rootPath, req.path);
    if (!filePath) return next();

    // L-3: Use assetHasExtension policy to distinguish client routes from asset paths.
    // Paths with recognized extensions (e.g. /assets/missing.js) are treated as assets
    // and will return 404 if missing. Paths without recognized extensions (e.g. /venues/4.5-star)
    // will proceed to the SPA fallback.
    if (assetHasExtension(filePath)) {
      // It's an asset path - check if the file exists and is compressible
      const extension = path.extname(filePath).toLowerCase();
      if (!COMPRESSIBLE_EXTENSIONS.has(extension)) return next();

      fs.stat(filePath, (error, stat) => {
        if (error || !stat.isFile() || stat.size < MIN_COMPRESS_BYTES) return next();

        let source: Buffer;
        let body: Buffer;
        let etag: string;
        try {
          source = fs.readFileSync(filePath);
          etag = etagForContent(source, encoding);
          body = encoding === 'gzip' ? compressedBody(`${filePath}#${etag}`, source) : source;
        } catch {
          return next();
        }

        const relativePath = path.relative(rootPath, filePath);
        res.setHeader('Content-Type', CONTENT_TYPES[extension] ?? 'application/octet-stream');
        if (encoding === 'gzip') res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('ETag', etag);
        res.setHeader('Vary', 'Accept-Encoding');
        res.setHeader('Cache-Control', cacheControlFor(relativePath));
        res.setHeader('Content-Length', String(body.length));
        res.setHeader('Last-Modified', stat.mtime.toUTCString());
        if (req.method === 'HEAD') {
          res.status(200).end();
          return;
        }
        res.status(200).end(body);
      });
      return;
    }

    // Client route (e.g. /venues/4.5-star) - proceed to SPA fallback
    // Express will fall through to the SPA handler
    next();
  };
}

export type EncodingChoice = 'gzip' | 'identity' | 'unacceptable';

/** Choose the representation for a request per RFC 7231 §5.3.4.
 *
 * An explicit `gzip` entry always beats `*`; `identity` is acceptable unless
 * the header excludes it (via `identity;q=0` or `*;q=0`). Gzip is preferred
 * when both are acceptable, and no acceptable representation is a 406.
 */
export function negotiateStaticEncoding(header: string): EncodingChoice {
  const qualities = new Map<string, number>();
  for (const { encoding, q } of parseAcceptEncoding(header)) {
    qualities.set(encoding, q);
  }
  const wildcard = qualities.get('*');
  const gzipQ = qualities.has('gzip') ? qualities.get('gzip')! : (wildcard ?? 0);
  const identityQ = qualities.has('identity') ? qualities.get('identity')! : (wildcard ?? 1);
  if (gzipQ > 0) return 'gzip';
  if (identityQ > 0) return 'identity';
  return 'unacceptable';
}

/** Check if the request accepts gzip encoding per RFC 7231. */
export function acceptsGzip(req: Request): boolean {
  return negotiateStaticEncoding(String(req.headers['accept-encoding'] ?? '')) === 'gzip';
}

/** Gzipped `index.html` for the SPA fallback, cached until the file changes. */
export function compressedIndexHtml(root: string): Buffer | null {
  const indexPath = path.resolve(root, 'index.html');
  try {
    const stat = fs.statSync(indexPath);
    if (!stat.isFile() || stat.size < MIN_COMPRESS_BYTES) return null;
    const source = fs.readFileSync(indexPath);
    return compressedBody(`${indexPath}#${etagForContent(source, 'gzip')}`, source);
  } catch {
    return null;
  }
}

/** Resolves a URL path inside `root`, or null when it escapes the directory. */
export function resolveInsideRoot(root: string, urlPath: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  if (decoded.includes('\0')) return null;
  const relative = decoded.replace(/^\/+/, '');
  if (!relative) return null;
  const resolved = path.resolve(root, relative);
  const boundary = path.resolve(root) + path.sep;
  if (resolved !== path.resolve(root) && !resolved.startsWith(boundary)) return null;
  return resolved;
}