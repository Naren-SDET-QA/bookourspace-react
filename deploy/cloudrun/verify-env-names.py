#!/usr/bin/env python3
"""Verify deployment environment-variable names and secret requirements.

Prints names and classifications only; never reads or prints environment values,
secret values or credential files. Read-only.
"""
from pathlib import Path
import re
import sys
import yaml

ROOT = Path(__file__).resolve().parents[2]
SERVICE = ROOT / "deploy/cloudrun/service.yaml"
TEMPLATE = ROOT / "deploy/env.production.example"
service = yaml.safe_load(SERVICE.read_text())
container = service["spec"]["template"]["spec"]["containers"][0]
items = {item["name"]: item for item in container.get("env", [])}
template_keys = set(re.findall(r"^([A-Z][A-Z0-9_]*)=\S*", TEMPLATE.read_text(), re.M))

secret_names = set()
for name, item in items.items():
    ref = item.get("valueFrom", {}).get("secretKeyRef", {}).get("name")
    if ref:
        secret_names.add(ref)

required = [
    "NODE_ENV", "APP_URL", "BOS_PRODUCTION_SUPABASE_PROJECT_ID", "SUPABASE_URL",
    "SUPABASE_PROJECT_ID", "VITE_SUPABASE_PROJECT_ID", "VITE_SUPABASE_URL",
    "SUPABASE_PUBLISHABLE_KEY", "VITE_SUPABASE_PUBLISHABLE_KEY",
    "BOS_LISTINGS_DATABASE_URL", "BOS_SERVER_HMAC_SECRET", "SUPABASE_SECRET_KEY",
    "BOS_PG_POOL_MAX", "BOS_NATIVE_APP_ORIGINS", "BOS_STAY_INCLUDE_DEMO",
    "BOS_STAY_ALLOW_DEMO_BOOKING", "BOS_PAYMENT_SANDBOX", "BOS_UPI_SANDBOX",
    "BOS_VENUE_PAYMENT_SANDBOX", "BOS_LOCAL_DEV_AUTH", "VITE_ENABLE_DEMO_DATA",
    "VITE_BOS_LOCAL_DEV_AUTH", "BOS_ALLOW_OWNER_MANUAL_SETTLEMENT",
    "BOS_DURABLE_SESSION_REVOCATION", "BOS_TRANSACTIONAL_EMAIL_PROVIDER",
]
missing = [name for name in required if name not in items]
print("mode=names-only; no values read from process environment or secret files")
print(f"service_env_count={len(items)} required_count={len(required)} secret_refs={sorted(secret_names)}")
for name in required:
    item = items.get(name)
    if item is None:
        print(f"MISSING  {name}")
        continue
    if item.get("valueFrom", {}).get("secretKeyRef"):
        kind = "secret-manager:" + item["valueFrom"]["secretKeyRef"]["name"]
    elif name in template_keys:
        kind = "literal/env-template"
    else:
        kind = "literal/service-only"
    print(f"PRESENT  {name}  [{kind}]")
unsafe_vite = sorted(n for n in items if n.startswith("VITE_") and re.search(r"SECRET|PASSWORD|SERVICE_ROLE|HMAC|PRIVATE", n))
print(f"unsafe_vite_secret_names={unsafe_vite}")
if missing or unsafe_vite:
    print("BLOCKED: environment name/secret-reference check failed", file=sys.stderr)
    sys.exit(1)
print("PASS: required deployment environment names and secret references are present; no values displayed")
