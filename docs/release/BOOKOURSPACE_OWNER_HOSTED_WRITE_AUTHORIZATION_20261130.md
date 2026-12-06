# Owner-gated hosted writes — 2026-11-30

Local application work is complete. Production remains **NO-GO** until the owner authorizes the writes below. This file is the exact packet. Reply with:

`APPROVE HOSTED WRITES 1-6`

or approve individual numbered items. Do not skip backup. Do not use `supabase db push`. Do not set `BOS_PRODUCTION_SUPABASE_PROJECT_ID` to `obkfgxjzlscungkhbyvq`.

## What is already done (local)

- LOGIN incident outcome: CONFIRMED WRITE, CURRENTLY EXPIRED (`cli_login_postgres`).
- Advertisement module implemented with the 16 Phase 52B recommended options.
- Durable session revocation implemented and proven on a throwaway two-instance cluster.
- Credential snapshots quarantined under `/Users/aa/BookOurSpace_Backups/credential-incident-quarantine-20261130/`.
- Hosted read-only compare: 85 history rows; pending `20261129100000` and `20261130120000`.

## Writes that still need a yes

### 1. Drop the expired CLI LOGIN role

```sql
-- Confirm no live sessions, then:
DROP ROLE cli_login_postgres;
```

Read-only pre-check (already done 2026-11-30): `rolcanlogin=true`, `rolvaliduntil=2026-11-29 15:08:03+00`, 0 table grants, member of `postgres`.

### 2. Rotate the Mumbai database password

Dashboard → Database → reset `postgres` password. Then update, without pasting secrets into chat:

- Keychain `bos-production-backup`
- Keychain `bookourspace-react-db` if used
- Secret Manager `bos-listings-database-url`
- Local gitignored `.env.local` DSN

### 3. Encrypted backup + restore rehearsal + PITR record

```bash
BOS_MUMBAI_CONFIRM_REF=obkfgxjzlscungkhbyvq \
  bash supabase/install_mumbai_migrations.sh --backup-only
```

Then isolated restore of the new `.gpg` (interactive GPG pinentry). Record the Supabase PITR window from the dashboard. Skip-backup is forbidden.

### 4. Apply the two pending migrations only

Pending files:

- `20261129100000_application_session_revocations.sql`
- `20261130120000_advertisement_campaigns.sql`

```bash
BOS_MUMBAI_APPLY_APPROVED=1 \
BOS_MUMBAI_CONFIRM_REF=obkfgxjzlscungkhbyvq \
BOS_MUMBAI_SKIP_PROFILE_BACKFILL_APPROVED=obkfgxjzlscungkhbyvq \
  bash supabase/install_mumbai_migrations.sh --apply
```

Requires a new encrypted backup path from step 3. The installer skips versions already in `schema_migrations`.

### 5. Dedicated production Supabase project

Mumbai `obkfgxjzlscungkhbyvq` is the development project. Production Node refuses it. Provision a new project, set `BOS_PRODUCTION_SUPABASE_PROJECT_ID` to that ref, and apply the full migration chain there after a backup.

### 6. Cloud Run deploy + post-deploy smoke

Follow `deploy/CHECKLIST.md` and `deploy/POST_DEPLOY.md`. Record `status.url`. Do not invent a hostname. Keep demo/sandbox flags off.

## Not in this packet

- Click/impression/conversion collection (deferred by design).
- Native store publish.
- Real Razorpay live charges.
- `supabase db push`.
- PATH `/Users/aa/.local/bin/supabase` (v2.117.0) against the linked project.

## After the writes

Re-run hosted RLS two-account isolation, payment sandbox, email, session-revocation across two Cloud Run instances, and the post-deploy smoke. Only then can the verdict move from NO-GO to GO.
