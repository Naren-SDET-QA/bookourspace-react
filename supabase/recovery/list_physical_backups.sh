#!/usr/bin/env bash
# Read-only Management API inventory of hosted physical backups.
#
# Lists WAL-G physical backups and PITR status for the shared Mumbai project.
# Never restores, never dumps, never changes roles.

set -euo pipefail
umask 077

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

EXPECTED_REF='obkfgxjzlscungkhbyvq'

fail() {
  printf 'BLOCKED: %s\n' "$1" >&2
  exit 2
}

[ "$#" -eq 0 ] || fail 'this inventory takes no arguments; it never runs backups restore.'
case "${BOS_BACKUP_RESTORE:-}" in
  ''|0|false|no) ;;
  *) fail 'BOS_BACKUP_RESTORE is not supported; hosted restore is never a rehearsal.' ;;
esac

command -v supabase >/dev/null 2>&1 || fail 'supabase CLI is required for backups list.'
command -v python3 >/dev/null 2>&1 || fail 'python3 is required to parse backup JSON.'

# Supabase CLI 2.117+ uses --project-ref for the Management API target.
# Keep the project explicit so a linked checkout cannot redirect the query.
JSON="$(supabase backups list --project-ref="$EXPECTED_REF" --output-format json)" || fail 'supabase backups list failed.'

python3 - "$JSON" <<'PY'
import json, sys
raw = sys.argv[1] if len(sys.argv) > 1 else ''
text = raw
start_obj = text.find('{')
start_arr = text.find('[')
starts = [i for i in (start_obj, start_arr) if i >= 0]
if not starts:
    print('BLOCKED: backups list returned no JSON.', file=sys.stderr)
    raise SystemExit(2)
obj = json.loads(text[min(starts):])
if not isinstance(obj, dict):
    print('BLOCKED: unexpected backups list payload.', file=sys.stderr)
    raise SystemExit(2)
pitr = obj.get('pitr_enabled')
walg = obj.get('walg_enabled')
region = obj.get('region')
backups = obj.get('backups') or []
print(f'project_ref=obkfgxjzlscungkhbyvq')
print(f'region={region}')
print(f'pitr_enabled={str(pitr).lower()}')
print(f'walg_enabled={str(walg).lower()}')
print(f'backup_count={len(backups)}')
stamps = []
for item in backups:
    status = item.get('status')
    inserted = item.get('inserted_at')
    physical = item.get('is_physical_backup')
    print(f'backup status={status} inserted_at={inserted} physical={str(physical).lower()}')
    if inserted:
        stamps.append(inserted)
if stamps:
    print(f'recovery_point_newest={stamps[0]}')
    print(f'recovery_point_oldest={stamps[-1]}')
print('NO_RESTORE: supabase backups restore was not invoked.')
if pitr is True:
    print('PITR: enabled')
else:
    print('PITR: disabled; daily physical WAL-G backups are the recovery window.')
PY
printf '%s\n' 'PASS: physical backup inventory completed without restore.'
