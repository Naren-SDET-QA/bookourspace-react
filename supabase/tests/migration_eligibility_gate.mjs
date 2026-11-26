#!/usr/bin/env node
/**
 * Migration deployment eligibility gate.
 *
 * Prints the hosted-eligible migration set, or refuses. This is the boundary the
 * hosted installer calls before it can build a plan or open a connection.
 *
 *   node supabase/tests/migration_eligibility_gate.mjs \
 *     --target production --mode plan --emit summary
 *   ... --mode apply   # additionally requires a signed owner authorization
 *   ... --emit files   # one eligible file path per line, nothing else
 *   ... --emit json    # machine-readable decision
 *
 * Exit: 0 decision produced · 2 refused · 3 invalid usage.
 * Never connects to a database, reads a credential or writes anything.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  loadPolicy,
  loadManifest,
  evaluateClassification,
  resolveHostedTarget,
  assertOwnerAuthorization,
  MigrationPolicyError,
} from './lib/migration_deployment_policy.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '../..');

const EXIT = { OK: 0, REFUSED: 2, USAGE: 3 };

function parseArgs(argv) {
  const args = { target: null, mode: 'plan', emit: 'summary' };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--target') args.target = argv[++index] ?? null;
    else if (arg === '--mode') args.mode = argv[++index] ?? 'plan';
    else if (arg === '--emit') args.emit = argv[++index] ?? 'summary';
    else if (arg === '--help' || arg === '-h') {
      console.log('usage: node supabase/tests/migration_eligibility_gate.mjs --target <production|local|ref> --mode <plan|apply> --emit <summary|files|json>');
      process.exit(EXIT.OK);
    } else {
      console.error(`REFUSED (MIGRATION_POLICY_USAGE): unknown argument ${arg}`);
      process.exit(EXIT.USAGE);
    }
  }
  if (!['plan', 'apply'].includes(args.mode)) {
    console.error(`REFUSED (MIGRATION_POLICY_USAGE): --mode must be plan or apply`);
    process.exit(EXIT.USAGE);
  }
  if (!['summary', 'files', 'json'].includes(args.emit)) {
    console.error('REFUSED (MIGRATION_POLICY_USAGE): --emit must be summary, files or json');
    process.exit(EXIT.USAGE);
  }
  return args;
}

function describe(target) {
  if (!target) return 'none (no implicit fallback)';
  if (target.kind === 'local') return 'local';
  return `${target.environment} ref=${target.ref}`;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const policy = loadPolicy(REPO_ROOT);
  const manifest = loadManifest(REPO_ROOT);
  const classified = evaluateClassification({ manifest, policy, enforceReviewedSet: true });
  // `production` is an explicit environment name resolved from the policy. An
  // empty or unknown value is still refused; there is no implicit fallback.
  const requestedRef = args.target === 'production' ? policy.hostedTarget.ref : args.target;
  const target = resolveHostedTarget({ ref: requestedRef, policy });

  if (target.kind === 'production' && args.mode === 'apply') {
    assertOwnerAuthorization({ policy });
  }

  const files = target.kind === 'local'
    ? manifest.migrations.map((migration) => migration.file)
    : classified.hosted.map((migration) => migration.file);
  const localOnly = classified.localOnly.map((migration) => migration.version);
  const authorization = policy.hostedTarget.authorization;

  if (args.emit === 'files') {
    process.stdout.write(`${files.join('\n')}\n`);
    return;
  }
  if (args.emit === 'json') {
    process.stdout.write(`${JSON.stringify({
      target: describe(target),
      mode: args.mode,
      eligible: files.length,
      localOnlyExcluded: localOnly,
      authorization: { status: authorization.status, decisionId: authorization.decisionId ?? null },
      files,
    }, null, 2)}\n`);
    return;
  }

  console.log(`migration eligibility : ${args.mode} target=${describe(target)}`);
  console.log(`hosted-eligible       : ${files.length}`);
  console.log(`local-only excluded   : ${localOnly.length ? localOnly.join(', ') : 'none'}`);
  console.log(
    `owner authorization   : ${authorization.status === 'signed' ? `signed (${authorization.decisionId})` : 'unsigned — hosted execution is blocked'}`,
  );
  if (args.mode === 'plan' && target.kind === 'production' && authorization.status !== 'signed') {
    console.log('plan status           : plan only; --apply will be refused until the designation is signed');
  }
}

try {
  main();
} catch (error) {
  if (error instanceof MigrationPolicyError) {
    console.error(`REFUSED (${error.code}): ${error.message}`);
    if (Object.keys(error.detail || {}).length) {
      for (const [key, value] of Object.entries(error.detail)) {
        console.error(`  ${key}: ${Array.isArray(value) ? value.join(', ') : String(value)}`);
      }
    }
    process.exit(EXIT.REFUSED);
  }
  console.error(`UNEXPECTED: ${error?.stack || error}`);
  process.exit(1);
}
