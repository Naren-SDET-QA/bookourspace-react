#!/usr/bin/env node
/**
 * Aggregate R-6 approval gate for the hosted Mumbai installer.
 *
 * This is a thin, fail-closed wrapper over the per-file guard in
 * `validate-migration-approval.mjs`. It requires the owner evidence file
 * (BOS_MIGRATION_APPROVALS) and validates EVERY pending migration against it:
 * exact file + SHA-256, canonical target, certifying preflight PASS, recovery
 * VERIFIED, one APPROVED entry per file, register entry, approval window and
 * single-file scope. One approval never authorizes another file.
 *
 * It never contacts a database and never writes approval artifacts.
 *
 * Usage:
 *   node scripts/validate-migration-approvals.mjs --approvals <evidence.json>
 *   node scripts/validate-migration-approvals.mjs <evidence.json>
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_REGISTER_PATH,
  readPendingMigrations,
  validateMigrationApproval,
} from './validate-migration-approval.mjs';

export function validateMigrationApprovals({ approvalsPath, registerPath = DEFAULT_REGISTER_PATH } = {}) {
  const pending = readPendingMigrations();
  const problems = [];
  if (!approvalsPath) {
    problems.push('no per-migration approval evidence file supplied (BOS_MIGRATION_APPROVALS); no migration is authorized');
    return { ok: false, pending: pending.length, problems };
  }
  for (const migration of pending) {
    const result = validateMigrationApproval({
      migration: migration.file,
      approvalsPath,
      registerPath,
    });
    for (const blocker of result.blockers) {
      problems.push(`${migration.version}: ${blocker}`);
    }
  }
  return { ok: problems.length === 0, pending: pending.length, problems };
}

function main(argv) {
  const options = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      console.log('usage: node scripts/validate-migration-approvals.mjs --approvals <evidence.json> [--register <file>]');
      return 0;
    }
    if (arg === '--approvals' || arg === '--register') {
      const value = argv[i + 1];
      if (!value) {
        console.error(`missing value for ${arg}`);
        return 2;
      }
      if (arg === '--approvals') options.approvalsPath = path.resolve(value);
      if (arg === '--register') options.registerPath = path.resolve(value);
      i += 1;
      continue;
    }
    if (arg.startsWith('-')) {
      console.error(`unknown argument: ${arg}`);
      return 2;
    }
    if (options.approvalsPath) {
      console.error(`unexpected extra argument: ${arg}`);
      return 2;
    }
    // The Mumbai installer passes the evidence file positionally.
    options.approvalsPath = path.resolve(arg);
  }

  const result = validateMigrationApprovals(options);
  if (!result.ok) {
    console.error(`BLOCKED: migration approvals incomplete (${result.pending} pending migration(s))`);
    for (const problem of result.problems) console.error(`- ${problem}`);
    return 2;
  }
  console.log(`PASS: ${result.pending} pending migrations each have a complete, current per-file approval`);
  return 0;
}

const invokedDirectly =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  process.exitCode = main(process.argv.slice(2));
}
