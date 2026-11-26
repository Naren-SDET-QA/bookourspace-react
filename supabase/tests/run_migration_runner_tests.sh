#!/usr/bin/env bash
# =============================================================================
# Approved migration runner — disposable PostgreSQL proof suite.
#
# Proves supabase/tests/run_approved_migration_set.mjs against a throwaway
# cluster that simulates hosted DEV:
#   * Supabase-compatible stub (roles, auth, storage, realtime publication)
#   * supabase/schema_and_rls.sql baseline
#   * the 73 migrations the hosted ledger already has
#   * then the allowlisted 51, the 2 excluded movie files and the duplicate pair
#
# Nothing here touches Supabase, staging, production or any existing database.
# The cluster, its data directory and all receipts live under $TMPDIR.
#
# Usage: bash supabase/tests/run_migration_runner_tests.sh
# Exit:  0 = every scenario passed
# =============================================================================
set -uo pipefail
export LC_ALL=C LANG=C

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
RUNNER="$REPO_ROOT/supabase/tests/run_approved_migration_set.mjs"
ALLOWLIST="$REPO_ROOT/supabase/migration-allowlists/hosted-dev-20261122.json"
STUB="$REPO_ROOT/supabase/tests/lib/supabase_local_stub.sql"
BASELINE="$REPO_ROOT/supabase/schema_and_rls.sql"
TMP_ROOT="$(mktemp -d "${TMPDIR:-/tmp}/bos-runner-tests.XXXXXX")" || exit 1
printf '%s\n' "BookOurSpace approved-runner scratch directory" > "$TMP_ROOT/.bos-owned"
PGDATA="$TMP_ROOT/pgdata"
OUT="$TMP_ROOT/output"
RECEIPTS="$TMP_ROOT/receipts"
PGPORT="$(python3 -c 'import socket;s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1]);s.close()')"
mkdir -p "$OUT" "$RECEIPTS"

PASSED=0; FAILED=0
pass() { PASSED=$((PASSED+1)); printf '  PASS  %s\n' "$1"; }
fail() { FAILED=$((FAILED+1)); printf '  FAIL  %s\n' "$1"; }
hdr()  { printf '\n=== %s ===\n' "$1"; }

cleanup() { pg_ctl -D "$PGDATA" stop -m immediate >/dev/null 2>&1 || true; rm -rf "$TMP_ROOT"; }
trap cleanup EXIT

pq()  { psql -h 127.0.0.1 -p "$PGPORT" -U postgres -X -q -v ON_ERROR_STOP=1 "$@"; }
pqc() { psql -h 127.0.0.1 -p "$PGPORT" -U postgres -X -q -A -t -d "$1" -c "$2"; }
mkdb(){ psql -h 127.0.0.1 -p "$PGPORT" -U postgres -X -q -d postgres -c "create database $1" >/dev/null; }
clonedb() { psql -h 127.0.0.1 -p "$PGPORT" -U postgres -X -q -d postgres -c "create database $1 template $2" >/dev/null; }
url_for() { printf 'postgres://postgres@127.0.0.1:%s/%s' "$PGPORT" "$1"; }
run_runner() { # db receipts-dir args...
  local db="$1" rec="$2"; shift 2
  BOS_MIGRATION_TARGET_URL="$(url_for "$db")" BOS_MIGRATION_CONFIRM="127.0.0.1:$PGPORT/$db" \
    node "$RUNNER" --receipts "$rec" "$@"
}
version_files() { node -e '
  const a=require(process.argv[1]);
  for(const e of a.alreadyApplied) console.log(e.version+"\t"+e.file);
' "$ALLOWLIST"; }

hdr "0. throwaway cluster + simulated hosted baseline"
initdb -D "$PGDATA" -U postgres --auth=trust >"$OUT/initdb.log" 2>&1 || { fail "initdb"; exit 1; }
pg_ctl -D "$PGDATA" -o "-p $PGPORT -k $TMP_ROOT -c listen_addresses=127.0.0.1" -l "$OUT/pg.log" start >/dev/null 2>&1 || { fail "pg start"; exit 1; }
pass "cluster on 127.0.0.1:$PGPORT"

mkdb bos_base || { fail "create bos_base"; exit 1; }
pq -d bos_base -f "$STUB" >"$OUT/stub.log" 2>&1 && pass "Supabase stub (roles, auth, storage, realtime)" || { fail "stub"; tail -5 "$OUT/stub.log"; exit 1; }
pq -d bos_base -f "$BASELINE" >"$OUT/baseline.log" 2>&1 && pass "baseline schema_and_rls.sql" || { fail "baseline"; tail -8 "$OUT/baseline.log"; exit 1; }

applied_count=0
while IFS=$'\t' read -r version file; do
  if pq -d bos_base -f "$REPO_ROOT/$file" >"$OUT/applied-$version.log" 2>&1; then
    applied_count=$((applied_count+1))
  else
    fail "already-applied migration $version"; tail -6 "$OUT/applied-$version.log"; break
  fi
done < <(version_files)
[ "$applied_count" -eq 73 ] && pass "73 already-applied migrations replayed (hosted-equivalent state)" || fail "applied replay: $applied_count/73"

clonedb bos_ok bos_base   >/dev/null && pass "clone bos_ok (success path)"   || fail "clone bos_ok"
clonedb bos_fault bos_base >/dev/null && pass "clone bos_fault (fault path)"  || fail "clone bos_fault"
clonedb bos_lock bos_base  >/dev/null && pass "clone bos_lock (lock path)"    || fail "clone bos_lock"

hdr "1. successful execution of the approved set"
set +e; run_runner bos_ok "$RECEIPTS/ok" --log "$RECEIPTS/ok/run.jsonl" >"$OUT/run-ok.log" 2>&1; rc=$?; set -e
[ "$rc" -eq 0 ] && pass "runner exit 0" || { fail "runner exit $rc"; tail -12 "$OUT/run-ok.log"; }
ok_pass=$(grep -c '^PASS ' "$OUT/run-ok.log" || true)
[ "$ok_pass" -eq 51 ] && pass "51/51 files applied" || fail "applied count $ok_pass/51"
receipt_ok="$(ls -1 "$RECEIPTS/ok"/*.json 2>/dev/null | head -1)"
node -e 'const r=require(process.argv[1]);process.exit(r.summary.succeeded===51&&r.summary.failed===0?0:1)' "$receipt_ok" \
  && pass "receipt: 51 succeeded, 0 failed" || fail "receipt summary wrong"

log_lines=$(wc -l < "$RECEIPTS/ok/run.jsonl" 2>/dev/null || echo 0)
[ "$log_lines" -eq 53 ] && pass "redacted JSONL log has start + 51 events + finish (53 lines)" || fail "log line count $log_lines (expected 53)"
grep -qiE "password|postgres://" "$RECEIPTS/ok/run.jsonl" && fail "log contains a credential or URL" || pass "log contains no credential or connection URL"

hdr "2. re-running an already completed migration set"
fp_before=$(pqc bos_ok "select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('public','cinema_private','storage')")
set +e; run_runner bos_ok "$RECEIPTS/ok" >"$OUT/run-ok-again.log" 2>&1; rc=$?; set -e
[ "$rc" -eq 3 ] && pass "refused with exit 3 (already recorded)" || fail "expected exit 3, got $rc"
grep -q "already recorded as successful" "$OUT/run-ok-again.log" && pass "message states versions are already recorded" || fail "missing refusal message"
fp_after=$(pqc bos_ok "select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('public','cinema_private','storage')")
[ "$fp_before" = "$fp_after" ] && pass "no DDL executed on re-run (object count unchanged: $fp_after)" || fail "schema changed on re-run"

hdr "3. modified migration hash rejection"
node -e '
const fs=require("fs");const p=process.argv[1];const m=JSON.parse(fs.readFileSync(p,"utf8"));
m.migrations[0].sha256="0".repeat(64);fs.writeFileSync("/tmp/bos-tampered-manifest.json",JSON.stringify(m));
' "$REPO_ROOT/supabase/MIGRATION_MANIFEST.json" 2>/dev/null || true
set +e
BOS_MIGRATION_TARGET_URL="$(url_for bos_ok)" BOS_MIGRATION_CONFIRM="127.0.0.1:$PGPORT/bos_ok" \
  node "$RUNNER" --receipts "$RECEIPTS/tamper" --manifest "/tmp/bos-tampered-manifest.json" >"$OUT/run-tamper.log" 2>&1
rc=$?; set -e
[ "$rc" -eq 2 ] && pass "tampered manifest refused with exit 2" || fail "expected exit 2, got $rc"
grep -qi "hash mismatch" "$OUT/run-tamper.log" && pass "error names the hash mismatch" || fail "no hash-mismatch message"

node -e '
const fs=require("fs");const a=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));
a.apply[0].sha256="a".repeat(64);fs.writeFileSync("/tmp/bos-tampered-allowlist.json",JSON.stringify(a));
' "$ALLOWLIST"
set +e
BOS_MIGRATION_TARGET_URL="$(url_for bos_ok)" BOS_MIGRATION_CONFIRM="127.0.0.1:$PGPORT/bos_ok" \
  node "$RUNNER" --receipts "$RECEIPTS/tamper2" --allowlist "/tmp/bos-tampered-allowlist.json" >"$OUT/run-tamper2.log" 2>&1
rc=$?; set -e
[ "$rc" -eq 2 ] && pass "tampered allowlist hash refused with exit 2" || fail "expected exit 2, got $rc"

hdr "3b. allowlist completeness and order rejection"
node -e '
const fs=require("fs");const a=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));
a.apply=a.apply.slice(0,-1);fs.writeFileSync("/tmp/bos-missing-allowlist.json",JSON.stringify(a));
' "$ALLOWLIST"
set +e
BOS_MIGRATION_TARGET_URL="$(url_for bos_ok)" BOS_MIGRATION_CONFIRM="127.0.0.1:$PGPORT/bos_ok" \
  node "$RUNNER" --dry-run --receipts "$RECEIPTS/missing" --allowlist /tmp/bos-missing-allowlist.json >"$OUT/run-missing.log" 2>&1
rc=$?; set -e
[ "$rc" -eq 2 ] && pass "missing executable entry refused with exit 2" || fail "expected missing-entry exit 2, got $rc"
grep -q "allowlist.apply does not match" "$OUT/run-missing.log" && pass "missing entry is named as allowlist disagreement" || fail "missing-entry message absent"

node -e '
const fs=require("fs");const a=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));
a.apply.push({version:"20990101000000",sha256:"0".repeat(64)});fs.writeFileSync("/tmp/bos-unexpected-allowlist.json",JSON.stringify(a));
' "$ALLOWLIST"
set +e
BOS_MIGRATION_TARGET_URL="$(url_for bos_ok)" BOS_MIGRATION_CONFIRM="127.0.0.1:$PGPORT/bos_ok" \
  node "$RUNNER" --dry-run --receipts "$RECEIPTS/unexpected" --allowlist /tmp/bos-unexpected-allowlist.json >"$OUT/run-unexpected.log" 2>&1
rc=$?; set -e
[ "$rc" -eq 2 ] && pass "unexpected executable entry refused with exit 2" || fail "expected unexpected-entry exit 2, got $rc"
grep -q "unknown migration" "$OUT/run-unexpected.log" && pass "unexpected entry is rejected as unknown" || fail "unexpected-entry message absent"

node -e '
const fs=require("fs");const a=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));
[a.apply[0],a.apply[1]]=[a.apply[1],a.apply[0]];fs.writeFileSync("/tmp/bos-reordered-allowlist.json",JSON.stringify(a));
' "$ALLOWLIST"
set +e
BOS_MIGRATION_TARGET_URL="$(url_for bos_ok)" BOS_MIGRATION_CONFIRM="127.0.0.1:$PGPORT/bos_ok" \
  node "$RUNNER" --dry-run --receipts "$RECEIPTS/reordered" --allowlist /tmp/bos-reordered-allowlist.json >"$OUT/run-reordered.log" 2>&1
rc=$?; set -e
[ "$rc" -eq 2 ] && pass "out-of-order executable entries refused with exit 2" || fail "expected order exit 2, got $rc"
grep -q "not in ascending version order" "$OUT/run-reordered.log" && pass "ordering refusal is explicit" || fail "ordering message absent"

hdr "4. excluded migration rejection"
node -e '
const fs=require("fs");const a=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));
a.apply.push({version:"20261102124513",sha256:"x"});
a.apply.sort((x,y)=>x.version.localeCompare(y.version));
fs.writeFileSync("/tmp/bos-excluded-allowlist.json",JSON.stringify(a));
' "$ALLOWLIST"
set +e
BOS_MIGRATION_TARGET_URL="$(url_for bos_ok)" BOS_MIGRATION_CONFIRM="127.0.0.1:$PGPORT/bos_ok" \
  node "$RUNNER" --receipts "$RECEIPTS/excl" --allowlist "/tmp/bos-excluded-allowlist.json" >"$OUT/run-excl.log" 2>&1
rc=$?; set -e
[ "$rc" -eq 2 ] && pass "superseded version in apply refused with exit 2" || fail "expected exit 2, got $rc"
grep -q "both apply and excluded" "$OUT/run-excl.log" && pass "error explains the apply/excluded overlap" || fail "missing overlap message"

hdr "4b. production / non-loopback target refusal"
set +e
BOS_MIGRATION_TARGET_URL="postgres://postgres:secret@db.abcdefgh.supabase.co:5432/postgres" BOS_MIGRATION_CONFIRM="db.abcdefgh.supabase.co:5432/postgres" \
  node "$RUNNER" --receipts "$RECEIPTS/prod" >"$OUT/run-prod.log" 2>&1
rc=$?; set -e
[ "$rc" -eq 2 ] && pass "cloud/pooler URL refused with exit 2" || fail "expected exit 2, got $rc"
grep -q "cloud/production host" "$OUT/run-prod.log" && pass "refusal names the cloud/production host" || fail "missing cloud refusal message"
grep -q "secret" "$OUT/run-prod.log" && fail "refusal leaked the password" || pass "refusal output leaks no credential"

set +e
BOS_MIGRATION_TARGET_URL="postgres://postgres@10.20.30.40:5432/postgres" BOS_MIGRATION_CONFIRM="10.20.30.40:5432/postgres" \
  node "$RUNNER" --receipts "$RECEIPTS/prod2" >"$OUT/run-remote-ip.log" 2>&1
rc=$?; set -e
[ "$rc" -eq 2 ] && pass "non-loopback IP refused with exit 2" || fail "expected exit 2, got $rc"

set +e
BOS_MIGRATION_TARGET_URL="$(url_for bos_ok)" BOS_MIGRATION_CONFIRM="127.0.0.1:1/wrong" \
  node "$RUNNER" --receipts "$RECEIPTS/prod3" >"$OUT/run-confirm.log" 2>&1
rc=$?; set -e
[ "$rc" -eq 2 ] && pass "mismatched BOS_MIGRATION_CONFIRM refused with exit 2" || fail "expected exit 2, got $rc"

hdr "5. duplicate version and duplicate-content handling"
node -e '
const fs=require("fs");const a=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));
a.apply.splice(1,0,{...a.apply[0]});
fs.writeFileSync("/tmp/bos-dup-allowlist.json",JSON.stringify(a));
' "$ALLOWLIST"
set +e
BOS_MIGRATION_TARGET_URL="$(url_for bos_ok)" BOS_MIGRATION_CONFIRM="127.0.0.1:$PGPORT/bos_ok" \
  node "$RUNNER" --receipts "$RECEIPTS/dup" --allowlist "/tmp/bos-dup-allowlist.json" >"$OUT/run-dup.log" 2>&1
rc=$?; set -e
[ "$rc" -eq 2 ] && pass "duplicated version in apply refused with exit 2" || fail "expected exit 2, got $rc"
grep -q "lists .* twice" "$OUT/run-dup.log" && pass "error names the duplicated version" || fail "missing duplicate message"

node -e '
const fs=require("fs");const a=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));
a.noop=[];a.apply.push({version:"20261112260000",sha256:"x"});
a.apply.sort((x,y)=>x.version.localeCompare(y.version));
fs.writeFileSync("/tmp/bos-noop-allowlist.json",JSON.stringify(a));
' "$ALLOWLIST"
set +e
BOS_MIGRATION_TARGET_URL="$(url_for bos_ok)" BOS_MIGRATION_CONFIRM="127.0.0.1:$PGPORT/bos_ok" \
  node "$RUNNER" --receipts "$RECEIPTS/noop" --allowlist "/tmp/bos-noop-allowlist.json" >"$OUT/run-noop.log" 2>&1
rc=$?; set -e
[ "$rc" -eq 2 ] && pass "duplicate-content no-op promoted to apply refused with exit 2" || fail "expected exit 2, got $rc"

hdr "6. failure halfway through a migration"
pq -d bos_fault -c "alter table public.reviews rename to reviews_hold" >/dev/null 2>&1
set +e; run_runner bos_fault "$RECEIPTS/fault" >"$OUT/run-fault.log" 2>&1; rc=$?; set -e
[ "$rc" -eq 6 ] && pass "runner stopped with exit 6" || fail "expected exit 6, got $rc"
grep -q "STOPPED at 20261112020000" "$OUT/run-fault.log" && pass "stopped at the failing file 20261112020000" || fail "did not stop at expected file"
after_fail=$(grep -c '^PASS ' "$OUT/run-fault.log" || true)
[ "$after_fail" -eq 5 ] && pass "exactly the 5 preceding files ran (…190000, …192224, …200000, …210000, …12010000)" || fail "unexpected files ran: $after_fail"
col_count=$(pqc bos_fault "select count(*) from information_schema.columns where table_schema='public' and table_name='enquiries' and column_name='business_id'")
[ "$col_count" = "0" ] && pass "partial statement of the failed file rolled back (no enquiries.business_id)" || fail "failed file left partial DDL behind"
fail_receipt="$(ls -1 "$RECEIPTS/fault"/*.json | head -1)"
node -e 'const r=require(process.argv[1]);const e=r.entries.at(-1);process.exit(e.status==="failed"&&e.exitCode!==0?0:1)' "$fail_receipt" \
  && pass "receipt records the failed file with a non-zero exit code" || fail "receipt missing failure entry"

hdr "6b. transaction shape: self-managed file rolls back, ambiguous file refused"
clonedb bos_atomic bos_base >/dev/null && pass "clone bos_atomic (atomicity path)" || fail "clone bos_atomic"
node -e '
const fs=require("fs"),crypto=require("crypto");
const manPath=process.argv[1], alPath=process.argv[2];
const V="20261111190000";
const selfSql="begin;\ncreate table public.atomic_probe(id int);\nalter table public.no_such_table add column x int;\ncommit;\n";
fs.writeFileSync("/tmp/bos-atomic.sql",selfSql);
const sha=crypto.createHash("sha256").update(selfSql).digest("hex");
const man=JSON.parse(fs.readFileSync(manPath,"utf8"));
const m=man.migrations.find(x=>x.version===V);m.file="/tmp/bos-atomic.sql";m.sha256=sha;
fs.writeFileSync("/tmp/bos-atomic-manifest.json",JSON.stringify(man));
const al=JSON.parse(fs.readFileSync(alPath,"utf8"));
const a=al.apply.find(x=>x.version===V);a.file="/tmp/bos-atomic.sql";a.sha256=sha;
fs.writeFileSync("/tmp/bos-atomic-allowlist.json",JSON.stringify(al));
const ambSql="begin;\ncreate table public.ambiguous_probe(id int);\ncommit;\nbegin;\ncommit;\n";
fs.writeFileSync("/tmp/bos-ambiguous.sql",ambSql);
const sha2=crypto.createHash("sha256").update(ambSql).digest("hex");
const man2=JSON.parse(fs.readFileSync(manPath,"utf8"));
const m2=man2.migrations.find(x=>x.version===V);m2.file="/tmp/bos-ambiguous.sql";m2.sha256=sha2;
fs.writeFileSync("/tmp/bos-ambiguous-manifest.json",JSON.stringify(man2));
const al2=JSON.parse(fs.readFileSync(alPath,"utf8"));
const a2=al2.apply.find(x=>x.version===V);a2.file="/tmp/bos-ambiguous.sql";a2.sha256=sha2;
fs.writeFileSync("/tmp/bos-ambiguous-allowlist.json",JSON.stringify(al2));
' "$REPO_ROOT/supabase/MIGRATION_MANIFEST.json" "$ALLOWLIST"

set +e
BOS_MIGRATION_TARGET_URL="$(url_for bos_atomic)" BOS_MIGRATION_CONFIRM="127.0.0.1:$PGPORT/bos_atomic" \
  node "$RUNNER" --receipts "$RECEIPTS/atomic" --manifest /tmp/bos-atomic-manifest.json --allowlist /tmp/bos-atomic-allowlist.json >"$OUT/run-atomic.log" 2>&1
rc=$?; set -e
[ "$rc" -eq 6 ] && pass "self-managed file stopped on its failing statement (exit 6)" || fail "expected exit 6, got $rc"
[ "$(pqc bos_atomic "select to_regclass('public.atomic_probe') is null")" = "t" ] \
  && pass "self-managed transaction rolled back its earlier statement (atomic_probe absent)" || fail "self-managed file left partial DDL"

set +e
BOS_MIGRATION_TARGET_URL="$(url_for bos_atomic)" BOS_MIGRATION_CONFIRM="127.0.0.1:$PGPORT/bos_atomic" \
  node "$RUNNER" --dry-run --receipts "$RECEIPTS/atomic2" --manifest /tmp/bos-ambiguous-manifest.json --allowlist /tmp/bos-ambiguous-allowlist.json >"$OUT/run-ambiguous.log" 2>&1
rc=$?; set -e
[ "$rc" -eq 5 ] && pass "ambiguous BEGIN/COMMIT shape refused with exit 5" || fail "expected exit 5, got $rc"
grep -qi "ambiguous transaction control" "$OUT/run-ambiguous.log" && pass "refusal explains the ambiguous transaction control" || fail "missing ambiguity message"
[ "$(pqc bos_atomic "select to_regclass('public.ambiguous_probe') is null")" = "t" ] \
  && pass "ambiguous file executed nothing" || fail "ambiguous file executed SQL"

hdr "7. recovery and safe resume"
set +e; run_runner bos_fault "$RECEIPTS/fault" >"$OUT/run-fault-again.log" 2>&1; rc=$?; set -e
[ "$rc" -eq 3 ] && pass "re-run without --resume refused (exit 3)" || fail "expected exit 3, got $rc"
pq -d bos_fault -c "alter table public.reviews_hold rename to reviews" >/dev/null 2>&1
set +e; run_runner bos_fault "$RECEIPTS/fault" --resume >"$OUT/run-resume.log" 2>&1; rc=$?; set -e
[ "$rc" -eq 0 ] && pass "--resume completed with exit 0" || { fail "--resume exit $rc"; tail -10 "$OUT/run-resume.log"; }
resume_pass=$(grep -c '^PASS ' "$OUT/run-resume.log" || true)
[ "$resume_pass" -eq 46 ] && pass "resumed at the failed file and applied the remaining 46" || fail "resume applied $resume_pass files (expected 46)"
resume_receipt="$(ls -1t "$RECEIPTS/fault"/*.json | head -1)"
node -e 'const r=require(process.argv[1]);process.exit(r.summary.succeeded===46&&r.summary.remaining===0?0:1)' "$resume_receipt" \
  && pass "resume receipt: 46 succeeded, 0 remaining" || fail "resume receipt summary wrong"
[ "$(pqc bos_fault "select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r'")" \
  -eq "$(pqc bos_ok "select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r'")" ] \
  && pass "fault+resume database matches the clean-run database (public table count)" || fail "fault+resume schema differs from clean run"

hdr "8. migration ledger accuracy"
ledger_tables=$(pqc bos_ok "select count(*) from pg_tables where schemaname='supabase_migrations'")
[ "$ledger_tables" = "0" ] && pass "runner created no supabase_migrations objects" || fail "runner touched supabase_migrations"
node -e '
const r=require(process.argv[1]);const a=require(process.argv[2]);
const cmd=r.ledger.repairCommand||"";const versions=cmd.split(/\s+/).filter(v=>/^\d{14}$/.test(v));
const excluded=new Set(a.excluded.map(e=>e.version));const noop=new Set(a.noop.map(e=>e.version));
const bad=versions.filter(v=>excluded.has(v)||noop.has(v));
if(versions.length!==51||bad.length!==0){console.error("versions",versions.length,"bad",bad);process.exit(1)}
console.log("repair command lists exactly the 51 applied versions, no excluded/no-op version");
' "$receipt_ok" "$ALLOWLIST" && pass "ledger repair command is accurate and exclusive" || fail "repair command wrong"
node -e 'const r=require(process.argv[1]);process.exit(r.ledger.written===false?0:1)' "$receipt_ok" && pass "receipt marks the ledger as unwritten" || fail "receipt claims a ledger write"

hdr "9. concurrent execution rejection"
( psql -h 127.0.0.1 -p "$PGPORT" -U postgres -X -q -d bos_lock -c "select pg_advisory_lock(hashtext('bos_approved_migration_runner_v1'))" -c "select pg_sleep(25)" >/dev/null 2>&1 & )
sleep 2
set +e; run_runner bos_lock "$RECEIPTS/lock" >"$OUT/run-lock.log" 2>&1; rc=$?; set -e
[ "$rc" -eq 4 ] && pass "advisory lock held elsewhere → exit 4" || fail "expected exit 4, got $rc"
grep -qi "advisory lock" "$OUT/run-lock.log" && pass "refusal names the advisory lock" || fail "missing advisory-lock message"
lock_file="$(node -e 'const os=require("os"),p=require("path"),c=require("crypto");console.log(p.join(os.tmpdir(),"bos-migration-runner-"+c.createHash("sha256").update(process.argv[1]).digest("hex").slice(0,16)+".lock"))' "127.0.0.1:$PGPORT/bos_lock")"
printf '%s %s\n' "$$" "test-lock" > "$lock_file"
set +e; run_runner bos_lock "$RECEIPTS/lock" >"$OUT/run-lockfile.log" 2>&1; rc=$?; set -e
[ "$rc" -eq 4 ] && pass "local pid lock held by a live process → exit 4" || fail "expected exit 4, got $rc"
rm -f "$lock_file"

hdr "10. final schema and application compatibility"
required="coupons coupon_redemptions service_delivery_profiles service_tracking_locations institutes businesses business_member_access customer_module_access provider_portal_memberships service_bookings"
missing=""
for t in $required; do [ "$(pqc bos_ok "select to_regclass('public.$t') is not null")" = "t" ] || missing="$missing $t"; done
[ -z "$missing" ] && pass "all 10 phase-critical tables exist" || fail "missing tables:$missing"
[ "$(pqc bos_ok "select to_regclass('public.movie_theatres') is null and to_regclass('cinema_private.admin_permissions') is null")" = "t" ] \
  && pass "superseded movie catalogue was not created" || fail "superseded movie objects exist"
[ "$(pqc bos_ok "select count(*) from pg_policies where policyname in ('movie_screen_visibility_guard','movie_listing_visibility_guard')")" = "0" ] \
  && pass "no restrictive movie visibility guard on live tables" || fail "restrictive movie guard present"
[ "$(pqc bos_ok "select is_nullable from information_schema.columns where table_schema='public' and table_name='listings' and column_name='business_id'")" = "NO" ] \
  && pass "listings.business_id is NOT NULL after 20261112230000" || fail "listings.business_id nullable"
[ "$(pqc bos_ok "select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='admin_upsert_stay_inventory'")" -ge 1 ] \
  && pass "admin_upsert_stay_inventory present (both duplicates define the same function)" || fail "stay inventory RPC missing"
rls=$(pqc bos_ok "select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relrowsecurity")
pol=$(pqc bos_ok "select count(*) from pg_policies where schemaname='public'")
[ "$rls" -ge 40 ] && pass "RLS enabled on $rls public tables" || fail "RLS only on $rls tables"
[ "$pol" -ge 60 ] && pass "$pol public policies present" || fail "only $pol policies"
anon_denied=$(pqc bos_ok "set role anon; select count(*) from public.coupons" 2>&1 | grep -ci "permission denied" || true)
[ "$anon_denied" -ge 1 ] && pass "anon cannot read coupons (permission denied as designed by SEC-04)" || fail "anon could read coupons"

set +e
(cd "$REPO_ROOT" && node --test tests/movie-architecture-contract.test.mjs >"$OUT/app-compat-arch.log" 2>&1)
rc_arch=$?
(cd "$REPO_ROOT" && npx --no-install tsx --test tests/movies-schema-compat.test.mjs >"$OUT/app-compat-schema.log" 2>&1)
rc_schema=$?
set -e
[ "$rc_arch" -eq 0 ] && pass "movie architecture contract test passes (canonical cinema_screens path)" || { fail "architecture contract failed"; tail -8 "$OUT/app-compat-arch.log"; }
[ "$rc_schema" -eq 0 ] && pass "movie schema compat tests pass (4/4, tsx)" || { fail "schema compat failed"; tail -8 "$OUT/app-compat-schema.log"; }

printf '\n=== RESULT ===\n'
printf 'passed: %s  failed: %s\n' "$PASSED" "$FAILED"
[ "$FAILED" -eq 0 ] && { echo "ALL SCENARIOS PASSED"; exit 0; }
echo "SCENARIOS FAILED"; exit 1
