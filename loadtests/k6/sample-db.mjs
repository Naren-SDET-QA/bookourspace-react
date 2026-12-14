#!/usr/bin/env node
/** Samples pg_stat_activity / pg_stat_database during a local k6 run. No secrets logged. */
import { Pool } from 'pg';
import fs from 'node:fs';

const url = process.env.DATABASE_URL;
const durationMs = Number(process.env.SAMPLE_MS || 25000);
const intervalMs = Number(process.env.INTERVAL_MS || 2000);
const out = process.env.OUT_FILE || '/tmp/bos-db-sample.json';
if (!url) { console.error('Set DATABASE_URL (disposable benchmark DB only)'); process.exit(2); }
const pool = new Pool({ connectionString: url, max: 1, connectionTimeoutMillis: 3000 });
const samples = [];
const started = Date.now();
while (Date.now() - started < durationMs) {
  try {
    const activity = await pool.query(`
      select state, count(*)::int as count
      from pg_stat_activity
      where datname = current_database() and pid <> pg_backend_pid()
      group by state order by state`);
    const db = await pool.query(`
      select numbackends, xact_commit, xact_rollback, blks_read, blks_hit,
             temp_files, temp_bytes, deadlocks, conflicts
      from pg_stat_database where datname = current_database()`);
    const locks = await pool.query(`
      select count(*)::int as waiting
      from pg_stat_activity
      where datname = current_database() and wait_event_type = 'Lock'`);
    samples.push({
      t: Date.now() - started,
      states: Object.fromEntries(activity.rows.map((r) => [r.state || 'unknown', r.count])),
      connections: Number(db.rows[0]?.numbackends || 0),
      xactCommit: Number(db.rows[0]?.xact_commit || 0),
      xactRollback: Number(db.rows[0]?.xact_rollback || 0),
      cacheHitRatio: (() => {
        const hit = Number(db.rows[0]?.blks_hit || 0); const read = Number(db.rows[0]?.blks_read || 0);
        return hit + read > 0 ? Number((hit / (hit + read)).toFixed(4)) : null;
      })(),
      waitingLocks: Number(locks.rows[0]?.waiting || 0),
    });
  } catch (error) {
    samples.push({ t: Date.now() - started, error: String(error?.message || error).slice(0, 160) });
  }
  await new Promise((resolve) => setTimeout(resolve, intervalMs));
}
await pool.end();
const summary = {
  samples,
  peakConnections: Math.max(0, ...samples.map((s) => s.connections || 0)),
  maxWaitingLocks: Math.max(0, ...samples.map((s) => s.waitingLocks || 0)),
  minCacheHitRatio: samples.map((s) => s.cacheHitRatio).filter((v) => v !== null).sort()[0] ?? null,
};
fs.writeFileSync(out, JSON.stringify(summary, null, 2));
console.log(JSON.stringify({ peakConnections: summary.peakConnections, maxWaitingLocks: summary.maxWaitingLocks, minCacheHitRatio: summary.minCacheHitRatio }));
