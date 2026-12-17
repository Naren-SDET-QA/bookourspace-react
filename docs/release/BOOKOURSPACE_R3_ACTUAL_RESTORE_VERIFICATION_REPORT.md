# BookOurSpace — R-3 Actual Restore Verification Report

Date: 2026-12-17  
Decision: **NO-GO — restore execution remains authorization-gated**

## Phase 1 — physical backup evidence

The existing read-only Management API inventory is the only available location
metadata for the eight WAL-G physical candidates. It reports 8/8 `COMPLETED`,
`physical=true`, project `obkfgxjzlscungkhbyvq`, WAL-G enabled, and timestamps
from `2026-12-10T02:38:55.466Z` through `2026-12-17T02:38:54.683Z`.

No physical backup files, object paths, provider checksums, manifest checksums or
WAL segment listings were exposed by the supported inventory command. No candidate
was selected or approved. Completeness and cryptographic integrity remain
**UNKNOWN** until provider restore or integrity evidence is authorized.

The local files under `/Users/aa/Downloads/bos-checkout-backups/` are dated
2026-11-12 development dumps, not the current production physical candidates, and
are not substitutes. Their local identification hashes were:

| File | SHA-256 | TOC entries |
|---|---|---:|
| `bookourspace_dev-20261112-1315.dump` | `38ad0f92d5e998dc6ac09a1f0cf6673b2cd93e124f5832d714601b95c2a91672` | 1916 |
| `bookourspace_dev-20261112-1352.dump` | `f4b0adfacb986e5659d033c5037dd5a8f429b31502ff23a3ff7694ecec0c31c1` | 2040 |
| `bookourspace_dev-20261112-1413.dump` | `28487e1768b97dc285dee1dc6bec3842e4c3a836280c5ec8ba026c09bbf0534e` | 2050 |

These hashes are not production recovery evidence.

## Phase 2 — restore preparation

| Check | Result |
|---|---|
| `initdb`, `pg_restore` | PostgreSQL 17.11 installed |
| Local disk | 101 GiB available; no restore artifact allocated |
| Restore harness | Prepared, loopback-only, disposable cleanup trap |
| Validation harness | Prepared, loopback-only, PostgreSQL-17-only and read-only |
| Fail-closed behavior | Previously verified; missing approval/target variables stop before restore |

The native harness requests mmap-backed shared memory and does not modify host
limits. No disposable cluster was created in this pass.

## Phase 3 — actual restore

**NOT EXECUTED.** Missing authorization values are the explicit R-3 gate:

- approval reference and owner-selected backup timestamp;
- DBA, independent verifier and cleanup owner;
- approved disposable PostgreSQL 17.11 target;
- approved execution window.

No restore exit status, database validation result or cleanup result exists for the
current physical candidates. No restore success is claimed.

## Phase 4 — independent verification

Prepared but pending actual restore: schemas, tables, sequences, constraints,
extensions, indexes, functions, RPCs, triggers, roles, grants, RLS, migration
ledger, representative integrity queries, verifier sign-off and cleanup proof.

## Phase 5 — hosted database and migration

Hosted project identity is read-only verified. Hosted ledger reconciliation remains
blocked by the missing authorized database read-only authentication path. No hosted
SQL, migration, deployment or credential operation was performed.

The 15-file package, SHA-256 manifest, Services exclusion and baseline remain
unchanged: **104 local / 98 hosted / 5 local-only / 7 pending / 15 hosted-package
files**. Services checksum remains
`056a0f18a8d15093e6e532de9cbbbfa4ae60ce3378219da9f42b42f77f3755c4`.

## Exact next actions

1. Owner selects one inventory timestamp and completes R-3 fields 1–9 and confirmations 10–14.
2. DBA runs the existing restore harness only within the approved window.
3. Independent verifier signs the complete validation output.
4. Cleanup owner records removal of the disposable target and artifacts.
5. DBA uses an authorized read-only database path to reconcile the hosted ledger.
6. Release owner separately approves the 15-file hosted migration package.

Final decision: **NO-GO**. No production write, hosted migration, deployment,
credential change, destructive action, commit or push occurred.

Provider mechanism resolution is documented in
`BOOKOURSPACE_R3_EXTERNAL_DEPENDENCY_RESOLUTION_REPORT.md`. The supported
metadata list does not expose a physical artifact URL, checksum or WAL manifest;
the owner must obtain that evidence or an explicit provider limitation before R-3
can become executable.
