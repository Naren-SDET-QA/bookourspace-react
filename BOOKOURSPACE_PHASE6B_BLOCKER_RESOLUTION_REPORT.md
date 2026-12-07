# BookOurSpace Phase 6B — Blocker Resolution Report

## Why Phase 6 was BLOCKED

The block is primarily **MISSING EVIDENCE / OWNER APPROVAL REQUIRED**, not a demonstrated source defect. The repository cannot establish whether a service-role JWT was ever exposed, whether it remains active, or which hosted/external consumers depend on it. Cloud Run, Secret Manager, CI/CD, Edge Function, Flutter build and external operator state are unavailable.

## Blocker register

| Blocker | Classification | Evidence | Risk | Required action/owner | Verification |
|---|---|---|---|---|---|
| Exposure provenance | MISSING EVIDENCE | No timestamp/channel/value/recipient established; P0 report found no local concrete leak | Rotation may be unnecessary or mistargeted | Security owner documents incident source or marks suspected | redacted incident timeline and affected secret/version |
| Affected credential active state | MISSING EVIDENCE | No secret metadata/version or provider invalidation record | An exposed credential may still work | Supabase/project owner checks metadata without retrieving value | version/status and post-invalidation evidence |
| Cloud Run consumer | MISSING EVIDENCE | Template references `SUPABASE_SECRET_KEY`; active revisions/IAM unavailable | outage or stale secret after cutover | DevOps owner performs read-only inventory | revision/secret-name/version mapping |
| CI/CD consumer | MISSING EVIDENCE | Repository contains templates/workflows but hosted bindings unavailable | build/deploy failure or log leakage | DevOps owner inventories bindings/logs | names/version references only |
| Edge Functions | MISSING EVIDENCE | No `supabase/functions` tree found | hidden privileged consumer | Supabase owner checks function settings/source | function names and secret names, no values |
| Flutter/native/external consumers | MISSING EVIDENCE | No service-role consumer found in repository; external build systems unknown | mobile/backend outage or leak | app/DevOps owners inventory external systems | consumer matrix complete |
| Replacement readiness | OWNER APPROVAL REQUIRED | No replacement credential created/approved | unsafe uncoordinated cutover | owner approves provider creation and secret manager | replacement version exists without value exposure |
| Old credential invalidation | OWNER APPROVAL REQUIRED | No cutover or no-old-use evidence | continued compromise or outage | security/provider owner approves revocation | old use absent and old credential rejected |
| Browser exposure | RESOLVED WITH EVIDENCE locally | guards/build reports show no service-role material in client output | deployed artifact could differ | retain deployed artifact/log verification | bundle/source-map/log scan |

## Decision

Rotation is technically feasible in principle, but not executable safely until the missing hosted/external consumer and credential-state evidence is obtained and the owner approves SR-001/SR-002/SR-003 separately.

