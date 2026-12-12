#!/usr/bin/env node
/**
 * Production Vite build. `.env.local` is loaded by Vite and can enable local
 * HMAC sign-in, demo fixtures, and local live-page persistence. Those flags
 * must never win a production bundle, even when they are set for `npm run dev`.
 *
 * Process env already set by Docker/Cloud Build still wins for public
 * Supabase values. This wrapper only pins the production-safety Vite flags.
 */
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const vite = path.join(root, 'node_modules', '.bin', 'vite');

const child = spawn(vite, ['build', ...process.argv.slice(2)], {
  cwd: root,
  stdio: 'inherit',
  env: {
    ...process.env,
    // A production build must not inherit the developer's .env/.env.local.
    // Those files can contain a test Razorpay key or a local Supabase target,
    // and Vite would bake every VITE_* value into dist/. Deployment-time
    // VITE_* values passed in the process environment still apply.
    BOS_DISABLE_ENV_FILE_LOADING: '1',
    VITE_ENABLE_DEMO_DATA: 'false',
    VITE_BOS_LOCAL_DEV_AUTH: '0',
    VITE_BOS_LIVE_PAGE_LOCAL: '0',
    VITE_AI_STUDIO_DEMO: '',
  },
});

child.on('exit', (code, signal) => {
  if (signal) process.exit(1);
  process.exit(code ?? 1);
});
child.on('error', (error) => {
  console.error(error.message);
  process.exit(1);
});
