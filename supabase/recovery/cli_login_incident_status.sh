#!/usr/bin/env bash
# Fail-closed status for the cli_login_postgres incident.
#
# Never rotates, never ALTER/DROP ROLE, never connects as postgres.
# CLOSED requires a live evidence file captured as bos_recovery_readonly.

set -euo pipefail
umask 077

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

fail() {
  printf 'BLOCKED: %s\n' "$1" >&2
  exit 2
}

open() {
  printf 'INCIDENT_OPEN: %s\n' "$1"
  printf '%s\n' 'NO_ROLE_CHANGE: ALTER/DROP/rotation were not attempted.'
  exit 2
}

[ "$#" -eq 0 ] || fail 'this status check takes no arguments and never changes roles.'
case "${BOS_RECOVERY_DBUSER:-}" in
  postgres|postgres.obkfgxjzlscungkhbyvq|cli_login_postgres|cli_login_postgres.obkfgxjzlscungkhbyvq)
    fail 'postgres and cli_login_postgres are refused; bos_recovery_readonly is required. No connection was opened.'
    ;;
esac

EVIDENCE="${BOS_CLI_LOGIN_EVIDENCE:-}"
if [ -z "$EVIDENCE" ]; then
  open 'live catalog evidence is missing. Capture production_assessment_readonly.sql as bos_recovery_readonly and set BOS_CLI_LOGIN_EVIDENCE to that file.'
fi
[ -f "$EVIDENCE" ] || open 'BOS_CLI_LOGIN_EVIDENCE is not a readable file.'
[ ! -L "$EVIDENCE" ] || fail 'BOS_CLI_LOGIN_EVIDENCE must not be a symlink.'

python3 - "$EVIDENCE" <<'PY'
import sys, re
from datetime import datetime, timezone
text = open(sys.argv[1], encoding='utf-8', errors='replace').read()
if 'CLI_LOGIN_EVIDENCE' not in text:
    print('INCIDENT_OPEN: evidence file has no CLI_LOGIN_EVIDENCE row from the hosted assessment.')
    print('NO_ROLE_CHANGE: ALTER/DROP/rotation were not attempted.')
    raise SystemExit(2)
if 'bos_recovery_readonly' not in text:
    print('INCIDENT_OPEN: evidence was not captured as bos_recovery_readonly.')
    print('NO_ROLE_CHANGE: ALTER/DROP/rotation were not attempted.')
    raise SystemExit(2)

def flag(name, pattern):
    m = re.search(pattern, text, re.I)
    return m.group(1).lower() if m else None

role_exists = flag('role_exists', r'role_exists[|=:\s]+(t|f|true|false)')
can_login = flag('rolcanlogin', r'rolcanlogin[|=:\s]+(t|f|true|false)')
sessions = re.search(r'active_sessions[|=:\s]+(\d+)', text, re.I)
member = flag('member_of_postgres', r'member_of_postgres[|=:\s]+(t|f|true|false)')
captured = re.search(r'captured_at[|=:\s]+([0-9T:\.\+\-Z]+)', text, re.I)

def as_bool(value):
    return value in {'t', 'true'}

if role_exists is None or can_login is None or sessions is None or member is None:
    print('INCIDENT_OPEN: CLI_LOGIN_EVIDENCE is incomplete.')
    print('NO_ROLE_CHANGE: ALTER/DROP/rotation were not attempted.')
    raise SystemExit(2)

session_count = int(sessions.group(1))
stale = False
if captured:
    raw = captured.group(1).replace(' ', 'T')
    try:
        stamp = datetime.fromisoformat(raw.replace('Z', '+00:00'))
        if stamp.tzinfo is None:
            stamp = stamp.replace(tzinfo=timezone.utc)
        age_hours = (datetime.now(timezone.utc) - stamp).total_seconds() / 3600
        stale = age_hours > 24
    except ValueError:
        stale = True
else:
    stale = True

closed = (
    (not as_bool(role_exists) or not as_bool(can_login))
    and session_count == 0
    and not as_bool(member)
    and not stale
)
if closed:
    print('INCIDENT_CLOSED: live catalog shows cli_login_postgres cannot log in, has no sessions, and is not a member of postgres.')
    print('NO_ROLE_CHANGE: ALTER/DROP/rotation were not attempted.')
    raise SystemExit(0)

print('INCIDENT_OPEN: live catalog does not meet closure (NOLOGIN, zero sessions, not a member of postgres, evidence <24h).')
print('NO_ROLE_CHANGE: ALTER/DROP/rotation were not attempted.')
raise SystemExit(2)
PY
