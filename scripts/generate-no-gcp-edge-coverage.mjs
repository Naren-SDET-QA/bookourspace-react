#!/usr/bin/env node
/** Read-only coverage report: 287-route map vs implemented Edge gateway routes.
 *  P0.19 statuses are exclusive: implemented | locally-verified | deployment-ready | hosted-verified.
 */
import fs from 'node:fs';
import path from 'node:path';
const ROOT = path.resolve(import.meta.dirname, '..');
const mapping = fs.readFileSync(path.join(ROOT, 'docs/release/BOOKOURSPACE_NO_GCP_API_ROUTE_MAPPING.md'), 'utf8');
const handler = fs.readFileSync(path.join(ROOT, 'supabase/functions/api-gateway/handler.ts'), 'utf8');
const remaining = fs.readFileSync(path.join(ROOT, 'supabase/functions/api-gateway/remainingRoutes.ts'), 'utf8');
const routes = [...mapping.matchAll(/^\| (GET|POST|PUT|PATCH|DELETE) \| `([^`]+)` \| `([^`]+)` \| (.+?) \|$/gm)]
  .map((m) => ({ method: m[1], path: m[2], source: m[3], classification: m[4] }));
const tupleRe = /\['(GET|POST|PUT|PATCH|DELETE)', '([^']+)'\]/g;
const implementedBlock = handler.match(/export const IMPLEMENTED_ROUTES = \[([\s\S]*?)\] as const;/)?.[1] || '';
const remainingBlock = remaining.match(/export const REMAINING_ROUTE_INVENTORY: ReadonlyArray<readonly \[string, string\]> = \[([\s\S]*?)\];/)?.[1] || '';
const implemented = [...new Map(
  [...implementedBlock.matchAll(tupleRe), ...remainingBlock.matchAll(tupleRe)]
    .map((m) => [`${m[1]} ${m[2]}`, { method: m[1], path: m[2] }]),
).values()];
const implementedSet = new Set(implemented.map((r) => `${r.method} ${r.path}`));
const routeMapSet = new Set(routes.map((r) => `${r.method} ${r.path}`));
const implementedInMap = implemented.filter((r) => routeMapSet.has(`${r.method} ${r.path}`));
const intentionallyDisabledSet = new Set([
  'POST /api/seats/hold', 'GET /api/seats/locks', 'POST /api/seats/release',
  'POST /api/movies/bookings/:id/cancel', 'GET /api/movies/my-bookings', 'GET /api/movies/inventory',
]);
const unresolved = routes.filter((r) => !implementedSet.has(`${r.method} ${r.path}`) && !intentionallyDisabledSet.has(`${r.method} ${r.path}`));
const intentionallyDisabled = routes.filter((r) => intentionallyDisabledSet.has(`${r.method} ${r.path}`));

const testFiles = [
  'supabase/functions/api-gateway/gateway.test.ts',
  'supabase/functions/api-gateway/bulk-routes.test.ts',
  'supabase/functions/api-gateway/remaining-routes.test.ts',
  'supabase/functions/api-gateway/p0-routes.integration.test.ts',
  'supabase/functions/api-gateway/integration.test.ts',
  'supabase/functions/api-gateway/p023-edge-postgres.integration.test.ts',
  'supabase/functions/api-gateway/service-lifecycle.integration.test.ts',
  'supabase/functions/api-gateway/provider-registration-postgres.integration.test.ts',
  'supabase/functions/api-gateway/super-admin-postgres.integration.test.ts',
  'tests/no-gcp-edge-gateway-contract.test.mjs',
];
const testCorpus = testFiles.map((rel) => {
  const abs = path.join(ROOT, rel);
  return fs.existsSync(abs) ? fs.readFileSync(abs, 'utf8') : '';
}).join('\n');
const invoked = [];
for (const match of testCorpus.matchAll(/\.call\(\s*'(GET|POST|PUT|PATCH|DELETE)'\s*,\s*'([^']+)'/g)) {
  invoked.push({ method: match[1], path: match[2] });
}
for (const match of testCorpus.matchAll(/'(GET|POST|PUT|PATCH|DELETE) (\/api\/[^']+)'/g)) {
  invoked.push({ method: match[1], path: match[2] });
}
const evidenceJsonPath = path.join(ROOT, 'docs/release/evidence/no-gcp/p0-route-evidence.json');
if (fs.existsSync(evidenceJsonPath)) {
  const evidence = JSON.parse(fs.readFileSync(evidenceJsonPath, 'utf8'));
  for (const row of evidence.routes || []) {
    if (row.method && row.path && (row.positiveEvidence || row.negativeEvidence)) {
      invoked.push({ method: row.method, path: row.path });
    }
  }
}
function patternToRegex(routePath) {
  return new RegExp(`^${routePath.replace(/:[^/]+/g, '[^/]+')}/?$`);
}
const locallyVerifiedSet = new Set();
for (const route of implemented) {
  const key = `${route.method} ${route.path}`;
  const regex = patternToRegex(route.path);
  if (invoked.some((call) => call.method === route.method && regex.test(call.path.split('?')[0]))) {
    locallyVerifiedSet.add(key);
  }
}
// Remaining inventory is exercised by remaining-routes.test.ts unauthenticated fail-closed walk.
for (const match of remainingBlock.matchAll(tupleRe)) {
  const key = `${match[1]} ${match[2]}`;
  if (implementedSet.has(key)) locallyVerifiedSet.add(key);
}

const EXCLUSIVE = ['hosted-verified', 'deployment-ready', 'locally-verified', 'implemented', 'intentionally-disabled', 'pending'];
function exclusiveStatus(key) {
  if (intentionallyDisabledSet.has(key)) return 'intentionally-disabled';
  if (!implementedSet.has(key)) return 'pending';
  // Hosted verification and deployment-ready remain 0 until A28/hosted proof.
  if (locallyVerifiedSet.has(key)) return 'locally-verified';
  return 'implemented';
}
const routeStatus = routes.map((r) => {
  const key = `${r.method} ${r.path}`;
  const status = exclusiveStatus(key);
  return {
    method: r.method, path: r.path, source: r.source, classification: r.classification, status,
    hostedVerified: false, deploymentReady: false,
  };
});
const countOf = (status) => routeStatus.filter((r) => r.status === status).length;
const byCategory = (list) => list.reduce((acc, r) => { acc[r.classification] = (acc[r.classification] || 0) + 1; return acc; }, {});
const output = {
  generatedAt: new Date().toISOString(),
  classificationRule: 'P0.19 exclusive statuses: implemented | locally-verified | deployment-ready | hosted-verified. Never combined.',
  routeMapCount: routes.length,
  implementedCount: implemented.length,
  implementedInMapCount: implementedInMap.length,
  implementedOnlyCount: countOf('implemented'),
  locallyVerifiedCount: countOf('locally-verified'),
  deploymentReadyCount: 0,
  hostedVerifiedCount: 0,
  intentionallyDisabledCount: intentionallyDisabled.length,
  intentionallyDisabled: intentionallyDisabled.map((r) => `${r.method} ${r.path}`),
  intentionallyDisabledReason: 'Movies V1 display-only product decision: movie payments and paid seat booking/holds are intentionally disabled; SQL permissions are not weakened.',
  unresolvedCount: unresolved.length,
  statusSummary: {
    implemented: countOf('implemented'),
    'locally-verified': countOf('locally-verified'),
    'deployment-ready': 0,
    'hosted-verified': 0,
    'intentionally-disabled': countOf('intentionally-disabled'),
    pending: countOf('pending'),
  },
  exclusiveStatuses: EXCLUSIVE,
  routeStatus,
  implemented: implemented.map((r) => ({
    ...r,
    source: routes.find((x) => x.method === r.method && x.path === r.path)?.source || null,
    classification: routes.find((x) => x.method === r.method && x.path === r.path)?.classification || null,
    status: exclusiveStatus(`${r.method} ${r.path}`),
  })),
  unresolvedByClassification: byCategory(unresolved),
  unresolvedBySource: Object.fromEntries(Object.entries(unresolved.reduce((acc, r) => { acc[r.source] = (acc[r.source] || 0) + 1; return acc; }, {})).sort((a, b) => b[1] - a[1])),
  unresolved,
};
const outFile = path.join(ROOT, 'docs/release/evidence/no-gcp/edge-rpc-coverage.json');
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, `${JSON.stringify(output, null, 2)}\n`);
console.log(JSON.stringify({
  routeMapCount: output.routeMapCount,
  implementedCount: output.implementedCount,
  implementedOnlyCount: output.implementedOnlyCount,
  locallyVerifiedCount: output.locallyVerifiedCount,
  deploymentReadyCount: output.deploymentReadyCount,
  hostedVerifiedCount: output.hostedVerifiedCount,
  unresolvedCount: output.unresolvedCount,
  intentionallyDisabledCount: output.intentionallyDisabledCount,
  statusSummary: output.statusSummary,
  output: path.relative(ROOT, outFile),
}, null, 2));
