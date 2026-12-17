#!/usr/bin/env python3
"""Fail-closed validation of owner-supplied provider backup evidence.

Offline only: no network calls, downloads, Supabase writes, or restore actions.
"""
import hashlib
import json
import os
import pathlib
import sys

def fail(message: str) -> "NoReturn":
    print(f"BLOCKED: {message}", file=sys.stderr)
    raise SystemExit(2)

if os.environ.get("BOS_PROVIDER_EVIDENCE_APPROVED") != "1":
    fail("BOS_PROVIDER_EVIDENCE_APPROVED=1 is required")
path = os.environ.get("BOS_PROVIDER_EVIDENCE_FILE")
if not path:
    fail("BOS_PROVIDER_EVIDENCE_FILE is required")
evidence_path = pathlib.Path(path)
if not evidence_path.is_file() or evidence_path.is_symlink():
    fail("evidence file must be a regular local file")
try:
    data = json.loads(evidence_path.read_text(encoding="utf-8"))
except Exception as exc:
    fail(f"invalid JSON evidence: {exc}")

required = {
    "project_ref", "backup_id", "backup_timestamp", "status", "physical",
    "artifact_path", "artifact_sha256", "checksum_method", "wal_evidence",
    "postgres_version", "cost_statement", "provider_response_reference",
}
missing = sorted(required - data.keys())
if missing:
    fail("missing required fields: " + ", ".join(missing))
if data["project_ref"] != "obkfgxjzlscungkhbyvq":
    fail("project_ref is not the designated project")
if data["status"] != "COMPLETED" or data["physical"] is not True:
    fail("backup is not explicitly COMPLETED and physical=true")
if data["postgres_version"] != "17.11":
    fail("backup compatibility is not explicitly PostgreSQL 17.11")
if not isinstance(data["wal_evidence"], dict) or data["wal_evidence"].get("complete") is not True:
    fail("WAL completeness evidence is missing or not explicitly complete")
if data["cost_statement"].get("chargeable") is not False:
    fail("cost statement does not explicitly prove no chargeable operation")
artifact = pathlib.Path(data["artifact_path"])
if not artifact.is_file() or artifact.is_symlink():
    fail("artifact_path is not a local regular file")
expected = str(data["artifact_sha256"]).lower()
if len(expected) != 64 or any(c not in "0123456789abcdef" for c in expected):
    fail("artifact_sha256 is not a SHA-256 value")
actual = hashlib.sha256(artifact.read_bytes()).hexdigest()
if actual != expected:
    fail("artifact SHA-256 does not match provider evidence")
if not data["checksum_method"]:
    fail("checksum verification method is empty")
print("PASS: provider evidence is complete, checksum-matched, PostgreSQL 17.11-compatible, and non-chargeable")
print(f"BACKUP_ID: {data['backup_id']}")
print(f"BACKUP_TIMESTAMP: {data['backup_timestamp']}")
print(f"ARTIFACT: {artifact}")
