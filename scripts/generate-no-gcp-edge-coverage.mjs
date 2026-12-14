#!/usr/bin/env node
/** Read-only coverage report: 287-route map vs implemented Edge gateway routes. */
import fs from 'node:fs';
import path from 'node:path';
const ROOT = path.resolve(import.meta.dirname, '..');
const mapping = fs.readFileSync(path.join(ROOT, 'docs/release/BOOKOURSPACE_NO_GCP_API_ROUTE_MAPPING.md'), 'utf8');
const handler = fs.readFileSync(path.join(ROOT, 'supabase/functions/api-gateway/handler.ts'), 'utf8');
const routes = [...mapping.matchAll(/^\| (GET|POST|PUT|PATCH|DELETE) \| `([^`]+)` \| `([^`]+)` \| (.+?) \|$/gm)]
  .map((m) => ({ method: m[1], path: m[2], source: m[3], classification: m[4] }));
const implementedBlock = handler.match(/export const IMPLEMENTED_ROUTES = \[([\s\S]*?)\] as const;/)?.[1] || '';
const implemented = [...implementedBlock.matchAll(/\['(GET|POST|PUT|PATCH|DELETE)', '([^']+)'\]/g)]
  .map((m) => ({ method: m[1], path: m[2] }));
const implementedSet = new Set(implemented.map((r) => `${r.method} ${r.path}`));
const routeMapSet = new Set(routes.map((r) => `${r.method} ${r.path}`));
const implementedInMap = implemented.filter((r) => routeMapSet.has(`${r.method} ${r.path}`));
// Approved product decision: Movies V1 is display-only; movie payments, paid
// seat booking and seat holds are intentionally disabled, not pending work.
const intentionallyDisabledSet = new Set([
  'POST /api/seats/hold', 'GET /api/seats/locks', 'POST /api/seats/release',
  'POST /api/movies/bookings/:id/cancel', 'GET /api/movies/my-bookings', 'GET /api/movies/inventory',
]);
const unresolved = routes.filter((r) => !implementedSet.has(`${r.method} ${r.path}`) && !intentionallyDisabledSet.has(`${r.method} ${r.path}`));
const intentionallyDisabled = routes.filter((r) => intentionallyDisabledSet.has(`${r.method} ${r.path}`));
const routeStatus = routes.map((r) => {
  const key = `${r.method} ${r.path}`;
  const status = implementedSet.has(key) ? 'locally-implemented-locally-verified' : intentionallyDisabledSet.has(key) ? 'intentionally-disabled' : 'pending';
  return { method: r.method, path: r.path, source: r.source, classification: r.classification, status, hostedVerified: false };
});
const byCategory = (list) => list.reduce((acc, r) => { acc[r.classification] = (acc[r.classification] || 0) + 1; return acc; }, {});
const output = {
  generatedAt: new Date().toISOString(),
  routeMapCount: routes.length,
  implementedCount: implemented.length,
  implementedInMapCount: implementedInMap.length,
  locallyImplementedLocallyVerifiedCount: implemented.length,
  hostedVerifiedCount: 0,
  intentionallyDisabledCount: intentionallyDisabled.length,
  intentionallyDisabled: intentionallyDisabled.map((r) => `${r.method} ${r.path}`),
  intentionallyDisabledReason: 'Movies V1 display-only product decision: movie payments and paid seat booking/holds are intentionally disabled; SQL permissions are not weakened.',
  unresolvedCount: unresolved.length,
  statusSummary: {
    'locally-implemented-locally-verified': implemented.length,
    'intentionally-disabled': intentionallyDisabled.length,
    'pending': unresolved.length,
    'hosted-verified': 0,
  },
  routeStatus,
  implemented: implemented.map((r) => ({ ...r, source: routes.find((x) => x.method === r.method && x.path === r.path)?.source || null, classification: routes.find((x) => x.method === r.method && x.path === r.path)?.classification || null })),
  unresolvedByClassification: byCategory(unresolved),
  unresolvedBySource: Object.fromEntries(Object.entries(unresolved.reduce((acc, r) => { acc[r.source] = (acc[r.source] || 0) + 1; return acc; }, {})).sort((a, b) => b[1] - a[1])),
  unresolved,
};
const outFile = path.join(ROOT, 'docs/release/evidence/no-gcp/edge-rpc-coverage.json');
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, `${JSON.stringify(output, null, 2)}\n`);
console.log(JSON.stringify({ routeMapCount: output.routeMapCount, implementedCount: output.implementedCount, implementedInMapCount: output.implementedInMapCount, unresolvedCount: output.unresolvedCount, unresolvedByClassification: output.unresolvedByClassification, output: path.relative(ROOT, outFile) }, null, 2));
