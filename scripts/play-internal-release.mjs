#!/usr/bin/env node
/**
 * Publish a signed AAB to the Google Play **internal testing** track.
 *
 * Usage:
 *   node scripts/play-internal-release.mjs \
 *     --service-account /secure/path/play-service-account.json \
 *     --aab android/app/build/outputs/bundle/release/app-release.aab \
 *     --version-code 10 \
 *     [--track internal] [--testers a@example.com,b@example.com] [--dry-run]
 *
 * Requirements:
 *   - the Play app `com.bookourspace.app` already exists in Play Console;
 *   - the service account has Play Console release permissions for it;
 *   - the service-account JSON is owner-provided and never committed.
 *
 * The script performs exactly one edit flow: create edit -> upload bundle ->
 * assign the release to the internal track -> optionally set internal testers ->
 * commit. It never promotes to production, never modifies the store listing and
 * never prints credential material.
 */
import fs from 'node:fs';
import process from 'node:process';
import { JWT } from 'google-auth-library';

const PACKAGE_NAME = 'com.bookourspace.app';
const API = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications';
const SCOPE = 'https://www.googleapis.com/auth/androidpublisher';

function parseArgs(argv) {
  const options = { track: 'internal', testers: '', dryRun: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--service-account') options.serviceAccount = argv[++index];
    else if (arg === '--aab') options.aab = argv[++index];
    else if (arg === '--version-code') options.versionCode = argv[++index];
    else if (arg === '--track') options.track = argv[++index];
    else if (arg === '--testers') options.testers = argv[++index];
    else if (arg === '--dry-run') options.dryRun = true;
    else throw new Error(`unknown argument: ${arg}`);
  }
  if (!options.serviceAccount) throw new Error('--service-account is required');
  if (!options.aab) throw new Error('--aab is required');
  if (!/^[1-9][0-9]{0,9}$/.test(String(options.versionCode || ''))) {
    throw new Error('--version-code must be a positive integer');
  }
  options.versionCode = Number(options.versionCode);
  if (options.track !== 'internal') {
    throw new Error('only the internal track is supported by this script');
  }
  if (!fs.existsSync(options.aab)) throw new Error(`AAB not found: ${options.aab}`);
  return options;
}

async function tokenFor(serviceAccountPath) {
  const credentials = JSON.parse(fs.readFileSync(serviceAccountPath, 'utf8'));
  if (!credentials.client_email || !credentials.private_key) {
    throw new Error('service-account JSON is missing client_email/private_key');
  }
  const client = new JWT({
    email: credentials.client_email,
    key: credentials.private_key,
    scopes: [SCOPE],
  });
  const token = await client.getAccessToken();
  if (!token?.token) throw new Error('could not obtain an access token');
  return token.token;
}

async function call(token, method, url, body, contentType = 'application/json') {
  const response = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': contentType },
    body: body === undefined ? undefined : contentType === 'application/json' ? JSON.stringify(body) : body,
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`${method} ${url.replace(API, '')} failed (${response.status}): ${text.slice(0, 300)}`);
  }
  return text ? JSON.parse(text) : {};
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const token = await tokenFor(options.serviceAccount);
  console.log(`[play] authenticated for ${PACKAGE_NAME}, versionCode ${options.versionCode}, track ${options.track}`);

  if (options.dryRun) {
    console.log('[play] dry run: credentials and artifact are present; no edit created');
    return;
  }

  const edit = await call(token, 'POST', `${API}/${PACKAGE_NAME}/edits`, {});
  console.log(`[play] edit ${edit.id} created`);
  try {
    const aab = fs.readFileSync(options.aab);
    await call(
      token,
      'POST',
      `${API}/${PACKAGE_NAME}/edits/${edit.id}/bundles?uploadType=media`,
      aab,
      'application/octet-stream',
    );
    console.log('[play] bundle uploaded');

    await call(token, 'PUT', `${API}/${PACKAGE_NAME}/edits/${edit.id}/tracks/${options.track}`, {
      track: options.track,
      releases: [{
        name: `BookOurSpace ${options.versionCode}`,
        versionCodes: [String(options.versionCode)],
        status: 'completed',
      }],
    });
    console.log(`[play] release assigned to ${options.track}`);

    const testers = String(options.testers || '').split(',').map((value) => value.trim()).filter(Boolean);
    if (testers.length > 0) {
      await call(token, 'PUT', `${API}/${PACKAGE_NAME}/edits/${edit.id}/testers/${options.track}`, {
        googleGroups: testers.filter((value) => value.includes('@')),
      });
      console.log(`[play] ${testers.length} tester address(es) assigned`);
    }

    await call(token, 'POST', `${API}/${PACKAGE_NAME}/edits/${edit.id}:commit`, {});
    console.log('[play] edit committed — internal testing release is live for testers');
  } catch (error) {
    await call(token, 'DELETE', `${API}/${PACKAGE_NAME}/edits/${edit.id}`).catch(() => {});
    throw error;
  }
}

main().catch((error) => {
  console.error(`[play] FAILED: ${error.message}`);
  process.exit(1);
});
