import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

/**
 * Schema ↔ application contract.
 *
 * The server and its data helpers address PostgreSQL directly, so a renamed or
 * dropped relation only shows up as a runtime 500. This reads every
 * `from|into|update|join public.<name>` target in the runtime code and requires
 * the name to exist as a table or a function in the baseline schema, the pinned
 * migration chain, or a reviewed-but-unapplied pending migration under
 * docs/ai/pending-migrations (optional features must exist in reviewed DDL even
 * while their production application is blocked on owner approval).
 *
 * It is deliberately source-level: it needs no database, so it runs in the unit
 * suite and fails fast on drift.
 */

const repoRoot = path.resolve(import.meta.dirname, '..');
const runtimeDirs = ['src/server', 'src/lib'];

function runtimeSources() {
  const files = [];
  for (const dir of runtimeDirs) {
    for (const name of readdirSync(path.join(repoRoot, dir))) {
      if (name.endsWith('.ts')) files.push(path.join(repoRoot, dir, name));
    }
  }
  return files;
}

function sqlSources() {
  const files = [path.join(repoRoot, 'supabase/schema_and_rls.sql')];
  const migrationsDir = path.join(repoRoot, 'supabase/migrations');
  for (const name of readdirSync(migrationsDir).sort()) {
    if (name.endsWith('.sql')) files.push(path.join(migrationsDir, name));
  }
  return files;
}

function referencedRelations() {
  const pattern = /\b(?:from|into|update|join)\s+public\.([a-z][a-z0-9_]*)/gi;
  const names = new Set();
  for (const file of runtimeSources()) {
    const source = readFileSync(file, 'utf8');
    for (const match of source.matchAll(pattern)) names.add(match[1].toLowerCase());
  }
  return [...names].sort();
}

function pendingSqlSources() {
  const dir = path.join(repoRoot, 'docs/ai/pending-migrations');
  if (!readdirSync(path.join(repoRoot, 'docs/ai'), { withFileTypes: true }).some((entry) => entry.isDirectory() && entry.name === 'pending-migrations')) {
    return [];
  }
  return readdirSync(dir).filter((name) => name.endsWith('.sql')).sort().map((name) => path.join(dir, name));
}

function definedRelations() {
  const tables = new Set();
  const functions = new Set();
  const pendingTables = new Set();
  const pendingFunctions = new Set();
  for (const file of pendingSqlSources()) {
    const source = readFileSync(file, 'utf8');
    for (const match of source.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?public\.([a-z][a-z0-9_]*)/gi)) {
      pendingTables.add(match[1].toLowerCase());
    }
    for (const match of source.matchAll(/create\s+(?:or\s+replace\s+)?function\s+public\.([a-z][a-z0-9_]*)/gi)) {
      pendingFunctions.add(match[1].toLowerCase());
    }
  }
  for (const file of sqlSources()) {
    const source = readFileSync(file, 'utf8');
    for (const match of source.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?public\.([a-z][a-z0-9_]*)/gi)) {
      tables.add(match[1].toLowerCase());
    }
    for (const match of source.matchAll(/create\s+(?:or\s+replace\s+)?function\s+public\.([a-z][a-z0-9_]*)/gi)) {
      functions.add(match[1].toLowerCase());
    }
  }
  return { tables, functions, pendingTables, pendingFunctions };
}

test('every relation or set-returning function the server queries exists in the schema chain', () => {
  const { tables, functions, pendingTables, pendingFunctions } = definedRelations();
  const missing = referencedRelations().filter((name) => !tables.has(name) && !functions.has(name));
  const undefinedRelations = missing.filter((name) => !pendingTables.has(name) && !pendingFunctions.has(name));
  assert.deepEqual(
    undefinedRelations,
    [],
    `runtime code queries public.${undefinedRelations.join(', public.')} but neither the baseline, a migration, nor a reviewed pending migration defines it`,
  );
});

test('the schema chain is discoverable, so the contract check cannot pass vacuously', () => {
  const { tables, functions } = definedRelations();
  assert.ok(tables.size >= 40, `expected the baseline/migrations to define many tables, saw ${tables.size}`);
  assert.ok(functions.size >= 20, `expected the baseline/migrations to define many functions, saw ${functions.size}`);
  assert.ok(referencedRelations().length >= 40, 'expected runtime code to reference many relations');
});
