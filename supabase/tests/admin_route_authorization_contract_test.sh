#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SERVER_FILE="$ROOT_DIR/server.ts"

python3 - "$SERVER_FILE" <<'PY'
from pathlib import Path
import sys

source = Path(sys.argv[1]).read_text()
routes = [
    "/api/admin/users/:id/status",
    "/api/admin/users/:id/role",
    "/api/admin/users/:id/verify",
]

for route in routes:
    marker = f"app.patch('{route}'"
    start = source.index(marker)
    end = source.find("\n  });", start)
    if end == -1:
        raise SystemExit(f"could not bound route: {route}")
    body = source[start:end]
    if "const claims = verifySessionTokenFromRequest(req);" not in body:
        raise SystemExit(f"missing session verification: {route}")
    if "if (claims.role !== 'admin') return res.status(403)" not in body:
        raise SystemExit(f"missing admin guard: {route}")
    if body.index("if (claims.role !== 'admin')") > body.index("mutateSupabaseUserFromRequest"):
        raise SystemExit(f"admin guard occurs after mutation: {route}")

print("admin mutation routes enforce session and admin authorization before mutation")
PY
