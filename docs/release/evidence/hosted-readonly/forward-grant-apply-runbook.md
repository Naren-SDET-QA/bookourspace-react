# Runbook: apply the forward grant migration on hosted (GATED — executes nothing on its own)

Target: `obkfgxjzlscungkhbyvq` (shared production+development, per owner decision 2026-12-05)
Migrations (two files, independently applicable):
- `supabase/migrations/20261205123000_stay_confirmation_grants_forward.sql` — GRANT `authenticated`
  EXECUTE on `stay_confirm_booking_for_actor(uuid, text, uuid)`
- `supabase/migrations/20261205124500_stay_confirm_booking_revoke_authenticated.sql` — REVOKE
  `authenticated` EXECUTE on `stay_confirm_booking(uuid, text)` (stays service-role-only)

Both statements are idempotent. The revoke sorts later so that, when both apply, the withdrawal of
the payment-only path is the last word; it carries no dependency on the grant and may be applied
on its own. No data, schema, RLS, storage, auth or role changes.

**Standing rules.** Every gate needs its recorded owner sign-off before the next step
starts. The agent never opens a hosted connection, never runs a hosted statement, and
never pastes secrets. Forbidden throughout: Supabase CLI `db dump` in any form
(including `--dry-run`), CLI login-role operations, committing credential files.

## Gate G0 — approvals

- [ ] Owner approves **both exact files** by hash and the execution window
  (date/time window, expected duration, rollback decision-maker):
  - grant `20261205123000` = `1af57701a50145ac11293253eed470da8e5cc02e8b2fca7365cfe84748cc931d`
  - revoke `20261205124500` = `acd576d852d0e8cb564656139573c6236a11db8ae61e6ab876b4785a4a9e51d1`
  - Applying either unsigned file, or a file whose hash differs, is a stop condition.
- [ ] Owner approves the read-only verification pack run that follows the apply
  (`forward-grant-verification-pack.md`, same directory) — and the pre-apply Block A
  snapshot described in G2.
- [ ] Owner acknowledges the unapplied-set understanding: **9 pending files** (hosted
  ledger 85 rows incl. baseline vs local manifest 93 at 2026-12-05T21:18Z): the six
  earlier pending migrations in the R-6 recovery package, plus `20261205123000` (grant),
  `20261205124500` (revoke) and `20261205140000` (search_path conformance). Each is a
  separate, separately-approved apply; this runbook covers the grant and the revoke, and
  the conformance migration is out of its scope.
- [ ] Owner designates executor (owner in the Dashboard SQL Editor recommended:
  auditable, no CLI credential risk) and verifier (second pair of eyes on pack output).

Sign-off (name + UTC time): ___________________________

## Gate G1 — fresh backup pair (immediately before the window, not earlier)

- [ ] Fresh encrypted database dump (`.gpg`) **of the application database**, plus a
  separate Storage-byte archive with per-object SHA-256, stored off-repository.
- [ ] Dump must come from the app database, not a default `postgres` database: confirm
  the dump's TOC header (`pg_restore -l`) names the expected dbname and contains more
  than one table. A pair whose TOC shows a single empty table is **not** a backup
  (see the 2026-12-05 rehearsal finding in the assessment log §17 and the restore
  rehearsal report).
- [ ] Decrypt and compare the plaintext SHA-256 against the recorded `SHA256SUMS`.
- [ ] Record archive paths, sizes, hashes, dbname, table count, roundtrip result.
- [ ] NO-GO on mismatch or on a single-table/TOC-suspect dump. Stop; do not proceed.

Sign-off: ___________________________

## Gate G2 — ledger check (read-only; run before any apply)

Dashboard → SQL Editor, owner session. This gate only reads; it changes nothing.

```sql
-- (a) Is the forward version already recorded?
select version, name, inserted_at
  from supabase_migrations.schema_migrations
 where version in ('20261205123000',   -- forward grants       (expect ABSENT)
                   '20261103201000',   -- creates _for_actor   (expect PRESENT)
                   '20261101000002')   -- creates 2-arg fn     (expect PRESENT)
 order by version;

-- (b) Orientation only: newest recorded versions. Do NOT read this as "the unapplied set".
select version, name, inserted_at
  from supabase_migrations.schema_migrations
 order by version desc
 limit 5;

-- (c) Dependency existence, proven rather than assumed.
select to_regprocedure('public.stay_confirm_booking_for_actor(uuid,text,uuid)') is not null
         as for_actor_exists,
       to_regprocedure('public.stay_confirm_booking(uuid,text)') is not null
         as two_arg_exists;

-- (d) Pre-apply ACL snapshot (also proves whether the brief bad grant ever landed here).
select p.oid::regprocedure as fn,
       coalesce(array_to_string(p.proacl::text[], ' '), '(default)') as acl
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and p.proname in ('stay_confirm_booking', 'stay_confirm_booking_for_actor')
 order by 1;
```

Decision table:

| (a) forward row | (c) both functions | Action |
|---|---|---|
| absent | `t, t` | proceed to G3 |
| present | any | apply already landed → **skip G3**, go to G4 verification |
| absent | any `f` | **NO-GO**: a dependency is missing; the file's `grant`/`revoke` would fail |

- [ ] Ledger position recorded, dependencies confirmed, pre-apply ACLs captured verbatim.
- [ ] Note any pre-existing `authenticated` entry on the 2-arg function in (d) — its
  presence confirms the brief bad grant reached this project, which the `REVOKE` then
  converges.

Sign-off: ___________________________

## Gate G3 — apply (owner executes; the agent does not touch hosted)

Apply method: Dashboard → SQL Editor, owner session. Each statement lives in its own
file, and each may be applied on its own (`begin;`/`commit;` not required — each is atomic):

**G3a — from `20261205123000` (the actor-bound grant):**

```sql
grant execute on function public.stay_confirm_booking_for_actor(uuid, text, uuid)
  to authenticated;
```

**G3b — from `20261205124500` (the payment-only revoke), applied after G3a or alone:**

```sql
revoke execute on function public.stay_confirm_booking(uuid, text)
  from authenticated;
```

- [ ] Both statements report success. A `REVOKE` of a never-held privilege succeeding is
  the expected no-op.
- [ ] Any ERROR: stop, record the exact message and the ledger/ACL state, go to Rollback
  assessment. No blind retries, no tool switching (no CLI fallback).
- [ ] Do **not** run these as a file migration via CLI; this gate is SQL-Editor only, so
  the ledger row is written by the apply owner in G3b.

**G3b — ledger row (only if the project expects one).** If the team records applied
versions manually, insert it in the same session; if migrations are recorded by CLI
elsewhere, leave the ledger alone and note which convention applies:

```sql
-- ONLY if this project maintains schema_migrations by hand:
insert into supabase_migrations.schema_migrations (version, name)
values ('20261205123000', 'stay_confirmation_grants_forward'),
       ('20261205124500', 'stay_confirm_booking_revoke_authenticated')
on conflict (version) do nothing;
```

- [ ] Convention for the ledger row decided and recorded (hand-inserted vs. absent-by-design).

Sign-off: ___________________________

## Gate G4 — verify with the pack

Run `forward-grant-verification-pack.md` Blocks A–C in the same session.

- [ ] Block A shows exactly:
  - `stay_confirm_booking(uuid, text)` → `{postgres,service_role}` (no `authenticated`)
  - `stay_confirm_booking_for_actor(uuid, text, uuid)` → `{postgres,service_role,authenticated}`
- [ ] Block A matches the G2(d) snapshot except for the intended `_for_actor` addition.
- [ ] Block B shows the `20261205123000` (grant) and `20261205124500` (revoke) ledger rows, or the recorded by-design absence for whichever was applied.
- [ ] Block C reads `f, t, t`.
- [ ] Any deviation: stop, record actual output, go to Rollback assessment.
- [ ] Optional smoke, only after the pack passes: one `/api/stays/holds/:token/confirm`
  round-trip against a **test** hold. Never real guest data.

Sign-off: ___________________________

## Gate G5 — record and close

- [ ] Append the pack's run-record section: timestamp, executor, verifier, ledger state
  before/after, pasted outputs, verdict.
- [ ] Dated entry in `docs/recovery/…` assessment log: version, executor, pack verdict.
- [ ] Confirm nothing else changed: no roles, RLS, storage, auth, schema, or data.

Sign-off: ___________________________

## Rollback assessment (only if G3 or G4 fails)

Trigger: apply ERROR, or pack output deviating from the expected table.
Default posture is **investigate, not auto-rollback** — a failed GRANT usually leaves the
prior working state intact. Re-read ACLs (G2 d / pack Block A) before deciding.

If rollback is explicitly approved:

```sql
revoke execute on function public.stay_confirm_booking_for_actor(uuid, text, uuid)
  from authenticated;
-- 2-arg function: nothing to restore; it was and stays service-role-only.
```

⚠️ **Rollback is coupled to the API.** Revoking the `_for_actor` grant re-breaks
`/api/stays/holds/:token/confirm`, which calls it via `withActor()` as `authenticated`
(expect HTTP 500 / 42501). A rollback must ship with the API reverted to `withServer()`
in the same change, or the endpoint stays broken. Re-run the pack afterwards and record
the episode.

---

**Status of this document.** Prepared 2026-12-05. It records what an approved apply
*would* do; no hosted statement was executed to produce it, and no hosted connection was
opened. Every gate above is unapproved until a signature line is filled in.
