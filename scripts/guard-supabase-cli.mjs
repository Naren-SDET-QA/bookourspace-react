#!/usr/bin/env node
/**
 * Guard against unsafe Supabase CLI invocations.
 *
 * Background: Supabase CLI 2.117.0 prints `Initialising login role...` and calls
 * its hosted `v1.createLoginRole` API with `read_only: false` before doing work
 * that looks local. `supabase db dump --dry-run` takes that same path and then
 * prints a connection script that includes a generated `PGPASSWORD`.
 *
 * `--dry-run` is therefore NOT a read-only flag and must never be treated as
 * one. This module is the single place that decides what a "safe" Supabase CLI
 * invocation is, and it is used by:
 *
 *   - `npm run guard:supabase-cli` (repository scan; exits 1 on any finding)
 *   - `supabase/recovery/logical_recovery_preflight.sh` (refuses to run at all
 *     if the caller tries to hand it CLI arguments)
 *   - `tests/cli-dump-guard.test.mjs` (regression coverage)
 *
 * The guard never executes the command it inspects, never reads environment
 * files, and never prints a command's environment or connection string.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Subcommands that may create, modify, or export hosted state. `dump` and
 * `--dry-run` are included deliberately: dry-run initialises a login role and
 * prints credentials.
 */
// Only command-position occurrences count. Prose inside comments, error
// messages, or JSDoc must stay allowed so a report can name the command.
const COMMAND_POSITION = String.raw`(?:^|[;&|]|\bthen\b|\bdo\b|\bexec\b)\s*(?:[A-Za-z_][A-Za-z0-9_]*=\S*\s+)*`;

const FORBIDDEN_PATTERNS = [
  {
    id: 'db-dump-dry-run',
    pattern: new RegExp(`${COMMAND_POSITION}supabase\\s+db\\s+dump\\b[^\\n]*--dry-run`, 'i'),
    reason: '--dry-run is not read-only for db dump; it initialises a login role and prints a generated password.',
  },
  {
    id: 'db-dump',
    pattern: new RegExp(`${COMMAND_POSITION}supabase\\s+db\\s+dump\\b`, 'i'),
    reason: 'Supabase CLI db dump initialises a login role and can print a generated password.',
  },
  {
    id: 'db-pull',
    pattern: new RegExp(`${COMMAND_POSITION}supabase\\s+db\\s+pull\\b`, 'i'),
    reason: 'db pull contacts the hosted project.',
  },
  {
    id: 'db-push',
    pattern: new RegExp(`${COMMAND_POSITION}supabase\\s+db\\s+push\\b`, 'i'),
    reason: 'db push applies migrations to the hosted project.',
  },
  {
    id: 'db-reset',
    pattern: new RegExp(`${COMMAND_POSITION}supabase\\s+db\\s+reset\\b`, 'i'),
    reason: 'db reset is destructive.',
  },
  {
    id: 'migration-remote',
    pattern: new RegExp(`${COMMAND_POSITION}supabase\\s+migration\\s+(list|up|repair)\\b`, 'i'),
    reason: 'Remote migration commands initialise a login role.',
  },
  {
    id: 'link',
    pattern: new RegExp(`${COMMAND_POSITION}supabase\\s+link\\b`, 'i'),
    reason: 'Linking stores project credentials locally.',
  },
  {
    id: 'login',
    pattern: new RegExp(`${COMMAND_POSITION}supabase\\s+(login|logout)\\b`, 'i'),
    reason: 'Login/logout mutates the local CLI credential store.',
  },
  {
    id: 'functions-mutate',
    pattern: new RegExp(`${COMMAND_POSITION}supabase\\s+functions\\s+(?!list\\b)\\w+`, 'i'),
    reason: 'Function deploy/delete mutates hosted state. functions list is the read-only inventory command.',
  },
  {
    id: 'storage-mutate',
    pattern: new RegExp(`${COMMAND_POSITION}supabase\\s+storage\\s+\\w+`, 'i'),
    reason: 'Storage CLI commands can mutate hosted objects.',
  },
  {
    id: 'secrets',
    pattern: new RegExp(`${COMMAND_POSITION}supabase\\s+secrets\\s+\\w+`, 'i'),
    reason: 'Secret list/set can expose or mutate hosted secrets.',
  },
  {
    id: 'backups-restore',
    pattern: new RegExp(`${COMMAND_POSITION}supabase\\s+backups\\s+restore\\b`, 'i'),
    reason: 'backups restore performs hosted PITR and is never a rehearsal.',
  },
];

/** File extensions worth scanning for executable invocations. */
const SCAN_EXTENSIONS = new Set(['.sh', '.bash', '.mjs', '.js', '.cjs', '.ts', '.yml', '.yaml', '.json']);

/** Directories that hold executable workflow definitions, not prose. */
const SCAN_ROOTS = ['scripts', 'supabase', '.github'];

/**
 * @param {string} text
 * @returns {{id: string, reason: string, match: string}[]}
 */
export function findForbiddenInvocations(text) {
  const findings = [];
  for (const line of String(text).split('\n')) {
    for (const { id, pattern, reason } of FORBIDDEN_PATTERNS) {
      if (pattern.test(line)) {
        findings.push({ id, reason, match: redactCommandLine(line) });
      }
    }
  }
  return findings;
}

/**
 * Redact anything that looks like a credential before a line is ever reported.
 * The guard must not become a new leak path.
 */
export function redactCommandLine(line) {
  return String(line)
    .replace(/(PGPASSWORD|PASSWORD|SECRET|TOKEN|KEY)\s*=\s*\S+/gi, '$1=<redacted>')
    .replace(/postgres(?:ql)?:\/\/[^\s'"]+/gi, 'postgres://<redacted>')
    .replace(/--db-url[= ]+\S+/gi, '--db-url <redacted>')
    .trim();
}

/**
 * Throws when the provided argv would run a forbidden Supabase CLI command.
 * Accepts an array (argv style) or a single command string.
 */
export function assertSafeSupabaseInvocation(argv) {
  const command = Array.isArray(argv) ? argv.join(' ') : String(argv ?? '');
  const findings = findForbiddenInvocations(command);
  if (findings.length > 0) {
    const details = findings.map((f) => `${f.id}: ${f.reason}`).join('; ');
    throw new Error(`FORBIDDEN_SUPABASE_CLI: ${details}`);
  }
  return true;
}

/**
 * Classify a Supabase CLI flag. `--dry-run` is explicitly unsafe.
 */
export function isReadOnlyFlag(flag) {
  const normalised = String(flag ?? '').trim().toLowerCase();
  if (normalised.startsWith('--dry-run')) return false;
  return ['--help', '-h', '--version', '-v'].includes(normalised);
}

function walk(dir, out = []) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name === 'docs' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (SCAN_EXTENSIONS.has(path.extname(entry.name))) out.push(full);
  }
  return out;
}

/**
 * Scan the repository's executable workflow files for forbidden invocations.
 * Prose under `docs/` is intentionally excluded: incident reports must be able
 * to name the command they describe.
 */
export function scanRepository(root = repoRoot) {
  const findings = [];
  for (const relative of SCAN_ROOTS) {
    const absolute = path.join(root, relative);
    let isDir = false;
    try {
      isDir = statSync(absolute).isDirectory();
    } catch {
      continue;
    }
    const files = isDir ? walk(absolute) : [absolute];
    for (const file of files) {
      let text;
      try {
        text = readFileSync(file, 'utf8');
      } catch {
        continue;
      }
      if (path.basename(file) === 'guard-supabase-cli.mjs') continue;
      for (const finding of findForbiddenInvocations(text)) {
        findings.push({ ...finding, file: path.relative(root, file) });
      }
    }
  }
  return findings;
}

/** CLI entry point. */
function main(argv) {
  const [mode, ...rest] = argv;
  if (mode === '--scan') {
    const findings = scanRepository();
    if (findings.length > 0) {
      console.error('FAIL: forbidden Supabase CLI invocation found in an executable workflow file.');
      for (const finding of findings) {
        console.error(`  ${finding.file} [${finding.id}] ${finding.reason}`);
        console.error(`    ${finding.match}`);
      }
      process.exit(1);
    }
    console.log(`PASS: no forbidden Supabase CLI invocation in ${SCAN_ROOTS.join(', ')}.`);
    return;
  }

  if (mode === '--check') {
    const command = rest.join(' ');
    if (!command) {
      console.error('Usage: node scripts/guard-supabase-cli.mjs --check "<command>"');
      process.exit(2);
    }
    try {
      assertSafeSupabaseInvocation(command);
    } catch (error) {
      console.error(`FAIL: ${error.message}`);
      process.exit(1);
    }
    console.log('PASS: command is not a forbidden Supabase CLI invocation.');
    return;
  }

  console.error('Usage: node scripts/guard-supabase-cli.mjs [--scan | --check "<command>"]');
  process.exit(2);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2));
}
