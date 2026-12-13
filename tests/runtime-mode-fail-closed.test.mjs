import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import { test } from 'node:test';

/**
 * Startup must fail closed on an ambiguous runtime mode.
 *
 * Every production control (PostgreSQL requirement, HMAC signing secret,
 * JSON-store ban, durable session revocation, HTTPS/HSTS, Supabase separation)
 * is keyed to NODE_ENV === 'production'. A deployed process whose NODE_ENV is
 * unset, misspelled or non-standard must refuse to boot instead of silently
 * running with the development posture.
 */

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      server.close(() => resolve(port));
    });
  });
}

async function startExpectingFailure(env) {
  const port = await freePort();
  const child = spawn(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'server.ts'], {
    cwd: process.cwd(),
    env: {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      // Deliberately isolate the child from the parent's environment: the
      // parent test runner sets NODE_ENV=test, which would mask the defect.
      PORT: String(port),
      BOS_LISTINGS_DATABASE_URL: '',
      BOS_PG_URL: '',
      BOS_SERVER_HMAC_SECRET: '',
      VITE_SUPABASE_URL: '',
      VITE_SUPABASE_PROJECT_ID: '',
      VITE_SUPABASE_PUBLISHABLE_KEY: '',
      VITE_SUPABASE_ANON_KEY: '',
      DISABLE_HMR: 'true',
      ...env,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let output = '';
  const exited = new Promise((resolve) => {
    child.on('exit', (code) => resolve(code));
  });
  child.stdout.on('data', (chunk) => { output += String(chunk); });
  child.stderr.on('data', (chunk) => { output += String(chunk); });
  const timeout = setTimeout(() => {
    child.kill('SIGKILL');
  }, 20_000);
  const code = await exited;
  clearTimeout(timeout);
  return { code, output };
}

test('a deployed process with an unset NODE_ENV refuses to boot', async () => {
  const { code, output } = await startExpectingFailure({ K_SERVICE: 'bookourspace-prod' });
  assert.equal(code, 1, output);
  assert.match(output, /BOS_NODE_ENV_INVALID/);
});

test('a deployed process with a non-standard NODE_ENV refuses to boot', async () => {
  for (const value of ['Production', 'prod', 'staging']) {
    const { code, output } = await startExpectingFailure({ K_SERVICE: 'bookourspace-prod', NODE_ENV: value });
    assert.equal(code, 1, `${value}: ${output}`);
    assert.match(output, /BOS_NODE_ENV_INVALID/);
  }
});

test('a database-backed process with an invalid NODE_ENV refuses to boot', async () => {
  const { code, output } = await startExpectingFailure({
    NODE_ENV: 'staging',
    BOS_LISTINGS_DATABASE_URL: 'postgresql://127.0.0.1:1/bookourspace',
  });
  assert.equal(code, 1, output);
  assert.match(output, /BOS_NODE_ENV_INVALID/);
});
