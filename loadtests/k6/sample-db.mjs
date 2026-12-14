#!/usr/bin/env node
/** Samples pg_stat_activity / pg_stat_database during a local k6 run. No secrets logged. */
import { Pool } from 'pg';
import fs from 'node:fs';
import os from 'node:os';
import { execSync } from 'node:child_process';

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
    const io = await pool.query(`
      select coalesce(sum(reads),0)::int as reads, coalesce(sum(writes),0)::int as writes,
             coalesce(sum(hits),0)::int as hits, coalesce(sum(evictions),0)::int as evictions
      from pg_stat_io where backend_type = 'client backend'`).catch(() => ({ rows: [{}] }));
    let pgCpu = 0; let pgRss = 0; let nodeCpu = 0; let nodeRss = 0;
    try {
      const ps = execSync('ps -axo %cpu=,rss=,comm=', { encoding: 'utf8' });
      for (const line of ps.split('\n')) {
        const m = line.trim().match(/^([0-9.]+)\s+(\d+)\s+(.+)$/);
        if (!m) continue;
        const cpu = Number(m[1]); const rss = Number(m[2]); const comm = m[3];
        if (comm.includes('postgres')) { pgCpu += cpu; pgRss += rss; }
        else if (comm.includes('node') || comm.includes('tsx')) { nodeCpu += cpu; nodeRss += rss; }
      }
    } catch { /* best effort */ }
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
      pgIoReads: Number(io.rows[0]?.reads || 0),
      pgIoWrites: Number(io.rows[0]?.writes || 0),
      pgIoHits: Number(io.rows[0]?.hits || 0),
      pgCpuPercent: Number(pgCpu.toFixed(1)),
      pgRssMb: Number((pgRss / 1024).toFixed(1)),
      nodeCpuPercent: Number(nodeCpu.toFixed(1)),
      nodeRssMb: Number((nodeRss / 1024).toFixed(1)),
      load1: Number(os.loadavg()[0].toFixed(2)),
      freeMemMb: Number((os.freemem() / 1048576).toFixed(0)),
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
  peakPgCpuPercent: Math.max(0, ...samples.map((s) => s.pgCpuPercent || 0)),
  peakPgRssMb: Math.max(0, ...samples.map((s) => s.pgRssMb || 0)),
  peakNodeCpuPercent: Math.max(0, ...samples.map((s) => s.nodeCpuPercent || 0)),
  peakNodeRssMb: Math.max(0, ...samples.map((s) => s.nodeRssMb || 0)),
  peakLoad1: Math.max(0, ...samples.map((s) => s.load1 || 0)),
  minFreeMemMb: Math.min(...samples.map((s) => s.freeMemMb ?? 0)),
  pgIoDelta: {
    reads: Math.max(0, ...samples.map((s) => s.pgIoReads || 0)) - Math.min(...samples.map((s) => s.pgIoReads || 0)),
    writes: Math.max(0, ...samples.map((s) => s.pgIoWrites || 0)) - Math.min(...samples.map((s) => s.pgIoWrites || 0)),
  },
};
fs.writeFileSync(out, JSON.stringify(summary, null, 2));
console.log(JSON.stringify({ peakConnections: summary.peakConnections, maxWaitingLocks: summary.maxWaitingLocks, minCacheHitRatio: summary.minCacheHitRatio }));
