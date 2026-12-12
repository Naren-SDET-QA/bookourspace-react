#!/usr/bin/env bash
# Read-only credential-bearing path guard. Prints paths/patterns only; never
# file contents. Default mode scans the index (the pre-commit hook). The CI
# mode (`--tracked`) scans every tracked path, because a clean checkout has
# nothing staged and the staged-only check could never fail there.
set -euo pipefail

MODE="${1:-staged}"

list_paths() {
  if [ "$MODE" = "--tracked" ]; then
    git ls-files -z
  else
    git diff --cached --name-only -z --diff-filter=ACMR
  fi
}

is_blocked_path() {
  case "$1" in
    .env|.env.*|.envrc|.npmrc|*.secret|*.secrets|*.credentials|*.pem|*.key|*.p12|*.mobileprovision|*.asc|*.gpg|*.jks|*.keystore|key.properties)
      [ "$1" = ".env.example" ] && return 1
      return 0
      ;;
  esac
  return 1
}

blocked=0
while IFS= read -r -d '' path; do
  if is_blocked_path "$path"; then
    printf 'BLOCKED credential-bearing path: %s\n' "$path" >&2
    blocked=1
  fi
done < <(list_paths)

if [ "$blocked" -ne 0 ]; then
  echo 'Refusing release/commit: remove credential-bearing files from the tree.' >&2
  exit 1
fi

# Inspect only added lines in the index. CI's gitleaks scan covers the checked
# out commit, but cannot protect a local commit when a secret is staged in an
# otherwise ordinary file. This deliberately reports categories and paths, not
# matched values. Placeholders, fixtures, tests, and incident documentation are
# excluded from heuristic assignment checks; high-confidence key formats still
# remain blocked everywhere unless clearly redacted.
set +e
python3 - <<'PY'
import re
import subprocess
import sys

diff = subprocess.run(
    ['git', 'diff', '--cached', '--unified=0', '--diff-filter=ACMR', '--no-color', '--'],
    check=False,
    capture_output=True,
    text=True,
).stdout

safe_markers = (
    'placeholder', 'example', 'fixture', 'test-only', 'test_secret',
    'local-only', 'not-a-secret', 'not-for-output', 'redacted', '<never',
    '__secret', '__password', '__token', '__production_', '${',
)

high_confidence = [
    ('private-key', re.compile(r'-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----')),
    ('cloud-access-token', re.compile(r'\b(?:gh[pousr]_[A-Za-z0-9_\-]{20,}|glpat-[A-Za-z0-9_\-]{20,}|xox[baprs]-[A-Za-z0-9-]{20,})\b')),
    ('supabase-secret-key', re.compile(r'\bsb_secret_[A-Za-z0-9_-]{16,}\b')),
    ('aws-access-key', re.compile(r'\bAKIA[0-9A-Z]{16}\b')),
    ('embedded-password-url', re.compile(r'\b(?:postgres(?:ql)?|mysql|redis)://[^\s/@:]+:[^\s/@]+@', re.I)),
]
assignment = re.compile(
    r'\b(?:password|passwd|pwd|secret|token|api[_-]?key)\b\s*[:=]\s*[\'\"]?([A-Za-z0-9_./+=:-]{16,})',
    re.I,
)

path = '<unknown>'
findings = []
for line in diff.splitlines():
    if line.startswith('diff --git '):
        match = re.search(r' b/(.+)$', line)
        path = match.group(1) if match else '<unknown>'
        continue
    if not line.startswith('+') or line.startswith('+++'):
        continue
    value = line[1:]
    lowered = value.lower()
    for category, pattern in high_confidence:
        if pattern.search(value) and not any(marker in lowered for marker in safe_markers):
            findings.append((path, category))
    # Generic assignments are only actionable in executable/configuration
    # files. Reports and fixtures routinely contain illustrative secret words.
    if not (path.startswith('docs/') or path.startswith('tests/') or path.startswith('e2e/')):
        match = assignment.search(value)
        if match and not any(marker in lowered for marker in safe_markers):
            findings.append((path, 'credential-assignment'))

seen = set()
for item in findings:
    if item not in seen:
        print(f'BLOCKED staged secret-like content: {item[0]} ({item[1]})', file=sys.stderr)
        seen.add(item)
if findings:
    print('Refusing commit: remove or securely provision staged credential material.', file=sys.stderr)
    raise SystemExit(1)
PY
staged_status=$?
set -e
[ "$staged_status" -eq 0 ] || exit "$staged_status"

set +e
bash "$(dirname "$0")/../supabase/tests/check_env_secrets.sh"
status=$?
set -e
# Exit 2 means there are no active env files (normal in CI); that is clean.
[ "$status" -eq 0 ] || [ "$status" -eq 2 ] || exit "$status"
