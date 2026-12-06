# BookOurSpace Local Supabase Security Verification Report

Date of verification: 2026-11-28

## Executive result

The local Supabase safety and isolation evidence is complete:

- Safety contract: **6/6 PASS**.
- Auth isolation: **20/20 PASS**.
- Storage isolation: **16/16 PASS**.
- Realtime E2E: **7/7 PASS**.
- Functional assertions: **43/43 PASS**.

The safety contract is reported separately because its six checks validate the
test boundary rather than application behavior.

## Test evidence

| Test | Result | Scope |
|---|---:|---|
| `supabase/tests/local_safety_contract_test.sh` | 6/6 PASS | Clears inherited hosted database selectors, rejects hosted/non-loopback targets, accepts loopback configuration, forces local identifiers, and leaves `SUPABASE_PROJECT_ID` unset. |
| `supabase/tests/run_local_auth_isolation.sh` | 20/20 PASS | Auth/RLS isolation for synthetic users A, B, and privileged user P across profiles, bookings, favorites, and module configuration rows. |
| `supabase/tests/run_local_storage_isolation.sh` | 16/16 PASS | Three Storage buckets, five required policies, two-user object isolation, public-media metadata visibility, byte verification, and unauthorized update/delete protection. |
| `supabase/tests/run_local_supabase_realtime_e2e.sh` | 7/7 PASS | WebSocket event delivery, booking authorization, reconnect/resume, OTP controls, recurring booking persistence, and private document access. |

## Generated local Docker projects

Each integration harness used a unique temporary project identifier and
removed only resources associated with that identifier.

| Harness | Generated project ID | Ownership evidence |
|---|---|---|
| Auth | `bos-auth-2168fd8864c4` | Harness container, volume, and network queries used `com.supabase.cli.project=<generated ID>`; all ownership checks passed. |
| Storage | `bos-storage-af7d6d4c42e5` | Observed label `com.supabase.cli.project=bos-storage-af7d6d4c42e5`; harness ownership checks covered containers, volumes, and networks. |
| Realtime | `bos-rt-b98d9b` | Observed label `com.supabase.cli.project=bos-rt-b98d9b`; harness ownership checks covered the generated stack. |

The earlier Docker project-ID compatibility issue was resolved by removing
the CLI-level `SUPABASE_PROJECT_ID=local` override and unsetting it before
each local `supabase start`. Application-facing local identifiers remain
separate.

## Cleanup and Docker preservation

For each integration run:

- Temporary containers were stopped and removed.
- Temporary volumes and networks were removed.
- No generated resources remained after cleanup.
- Before/after Docker inventories were identical for pre-existing containers,
  volumes, and networks.
- No Docker prune or broad cleanup command was used.

The pre-existing `bos-storage-restore-check` resources had a different
project ID and were preserved.

## Disk observations

The host had approximately **92 GB available** before and after the verified
integration runs. No material disk change was observed.

## Coverage details

### Auth isolation

- Synthetic identities A, B, and P.
- Profile ownership and visibility.
- Booking ownership and participant visibility.
- User favorites isolation.
- User module configuration isolation.
- Authenticated RLS behavior for customer and privileged roles.

### Storage isolation

- `bos-public-media`.
- `bos-private-documents`.
- `bos-private-profile-media`.
- Five required Storage policy definitions.
- Private object upload/download isolation.
- Public media metadata relationship and visibility.
- Downloaded-byte comparison for public media.
- Protection against unauthorized update and delete operations.

### Realtime E2E

- GPS subscription delivery across five service categories.
- Booking-specific read/publish authorization.
- Reconnect and subscription resume behavior.
- Prescription-gated single-use OTP flow.
- OTP wrong-attempt limits.
- Recurring booking persistence.
- Private document upload/read isolation.

## Limitations

These results prove behavior of isolated local Supabase/Docker stacks created
by the harnesses. They do not prove the state or behavior of the hosted
project.

Specifically, this evidence does not establish:

- Hosted Production RLS correctness.
- Hosted Production Auth configuration.
- Hosted Production Storage buckets or policies.
- Hosted Production Realtime configuration or delivery.
- Hosted migration parity.
- Hosted backup, restore, or disaster-recovery readiness.
- Production deployment or application readiness.

The hosted shared project `obkfgxjzlscungkhbyvq` was **not contacted** during
these verifications. No hosted credentials were accessed, displayed, or used.

## Final interpretation

Local security verification: **PASS — 43/43 functional assertions**.

Hosted Production verification: **NOT TESTED**.

Production readiness: **NOT ESTABLISHED by this report**.
