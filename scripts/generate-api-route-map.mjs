#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const files = ['server.ts', ...fs.readdirSync(path.join(root, 'src/server')).filter((name) => name.endsWith('.ts')).map((name) => `src/server/${name}`)];
const rows = [];
const routePattern = /app\.(get|post|put|patch|delete)\((\[[\s\S]*?\]|'[^']+'|"[^"]+")/g;
for (const file of files) {
  const source = fs.readFileSync(path.join(root, file), 'utf8');
  let match;
  while ((match = routePattern.exec(source))) {
    const literal = match[2];
    const paths = [...literal.matchAll(/['"](\/[^'"]+)['"]/g)].map((item) => item[1]).filter((item) => item.startsWith('/api/'));
    for (const route of paths) rows.push({ method: match[1].toUpperCase(), route, file });
  }
}
const unique = [...new Map(rows.map((row) => [`${row.method} ${row.route}`, row])).values()].sort((a, b) => `${a.route}${a.method}`.localeCompare(`${b.route}${b.method}`));
const classify = (row) => {
  if (/^\/api\/(health|live|ready)/.test(row.route)) return 'Cloudflare Pages/health-compatible';
  if (/^(GET) \/api\/(listings|service-catalog|stays\/search|movies\/inventory|login-branding)/.test(`${row.method} ${row.route}`)) return 'Supabase/RPC or authenticated Pages-compatible read';
  if (/webhook|payments|checkout|bookings|holds|refund|admin|provider|auth|notifications|upload|publish|rollback|ownership|businesses/.test(row.route)) return 'Server-authoritative Edge Function/RPC required';
  return 'Supabase Edge Function/RPC or Pages-compatible implementation required';
};
const lines = [
  '# BookOurSpace — No-GCP API Route Mapping', '',
  `Generated locally on ${new Date().toISOString()}.`,
  `Unique Express API route registrations mapped: **${unique.length}**.`, '',
  'This inventory is intentionally conservative. Express routes are not silently reimplemented in the browser. The Cloudflare Pages Function proxies `/api/*` only to an owner-approved HTTPS API origin; until that secret exists it returns a controlled 503.', '',
  '| Method | Route | Source | Safe target classification |', '|---|---|---|---|',
  ...unique.map((row) => `| ${row.method} | \`${row.route}\` | \`${row.file}\` | ${classify(row)} |`),
  '', '## Gate interpretation', '',
  '- Public reads may be moved to Supabase RPC/Edge Functions only after equivalent authorization and RLS tests pass.',
  '- Booking, payment, webhook, admin, provider, auth and notification mutations remain server-authoritative and require explicit Edge Function/RPC implementations; they are not claimed migrated by this file.',
  '- The route proxy does not contain database, service-role, HMAC or payment secrets.',
  '- No hosted migration, deployment, DNS change or credential change was performed.',
];
fs.writeFileSync(path.join(root, 'docs/release/BOOKOURSPACE_NO_GCP_API_ROUTE_MAPPING.md'), `${lines.join('\n')}\n`);
console.log(JSON.stringify({ routes: unique.length, output: 'docs/release/BOOKOURSPACE_NO_GCP_API_ROUTE_MAPPING.md' }));
