#!/usr/bin/env node
/**
 * Release-readiness gate for the protected Android signing path.
 *
 * Reports PASS/BLOCKED per check and exits non-zero when any check is blocked,
 * so this can be used as a real gate instead of an advisory printout. It never
 * reads or prints a secret value: only names and metadata.
 */
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const workflow = readFileSync('.github/workflows/android-release.yml', 'utf8');
const gradle = readFileSync('android/app/build.gradle', 'utf8');
const checks = [];

function check(name, ok, detail) {
  checks.push({ name, status: ok ? 'PASS' : 'BLOCKED', detail });
}

check('manual workflow', /workflow_dispatch:/.test(workflow), 'android-release.yml must be manually triggered');
check('no publish step', !/gradle-play-publisher|publishBundle|publishRelease/i.test(workflow), 'workflow contains no Play publishing action');
check('protected signing secret names', ['ANDROID_KEYSTORE_B64', 'ANDROID_KEYSTORE_PASSWORD', 'ANDROID_KEY_ALIAS', 'ANDROID_KEY_PASSWORD', 'ANDROID_UPLOAD_CERT_SHA256'].every((name) => workflow.includes(name)), 'all signing and approved-certificate secret names are referenced');
check('ephemeral cleanup', /if: always\(\)[\s\S]*rm -f android\/key\.properties android\/release-upload\.keystore/.test(workflow), 'temporary signing files are removed');
check('signing after untrusted build work', workflow.indexOf('Materialize ephemeral signing inputs') > workflow.indexOf('Run release gates'), 'signing material is created only after lint/test/build');
check('Capacitor sync before the bundle', /npx cap sync android/.test(workflow), 'the native project must contain the built web assets');
check('release-only signing', /signingConfig signingConfigs\.release/.test(gradle), 'release signing is conditional in Gradle');
check('root-relative keystore path', /storeFile rootProject\.file\(keystoreProperties\['storeFile'\]\)/.test(gradle), 'the CI keystore lives in android/, not android/app/');
check('version supplied per run', /BOS_VERSION_CODE/.test(gradle) && /inputs\.version_code/.test(workflow), 'versionCode is not hardcoded');
check('certificate fingerprint verification', /keytool -printcert -jarfile[\s\S]*ACTUAL_CERT_SHA256[\s\S]*EXPECTED_CERT_SHA256/.test(workflow), 'signed AAB certificate is compared with the approved fingerprint');
check('local signing material absent', !existsSync('android/key.properties'), 'no local signing properties are present');
check('unsigned artifact is not mistaken for signed', !existsSync('android/app/build/outputs/bundle/release/app-release.aab') || !existsSync('android/key.properties'), 'local AAB is not treated as signed without key.properties');

function ghJson(args) {
  return execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

const repo = process.env.GITHUB_REPOSITORY;
if (repo && process.env.CI === 'true') {
  try {
    const metadata = JSON.parse(ghJson(['api', `repos/${repo}/environments/android-release`]));
    check('GitHub release environment', metadata?.name === 'android-release', 'protected environment exists');
    const rules = Array.isArray(metadata?.protection_rules) ? metadata.protection_rules : [];
    const reviewers = rules.find((rule) => rule?.type === 'required_reviewers');
    check(
      'required reviewers configured',
      Boolean(reviewers) && Number(reviewers?.reviewers?.length || 0) >= 1,
      'the android-release environment must require at least one reviewer',
    );
    check(
      'self review prevented',
      reviewers?.prevent_self_review === true,
      'the release owner must not be able to approve their own deployment',
    );
  } catch {
    check('GitHub release environment', false, 'environment metadata unavailable; no secret values were read');
  }
} else {
  check('GitHub release environment', false, 'not queried outside an approved CI context');
}

for (const item of checks) console.log(`${item.status}: ${item.name} — ${item.detail}`);
const blocked = checks.filter((item) => item.status === 'BLOCKED');
console.log(`SUMMARY: ${checks.length - blocked.length} passed, ${blocked.length} blocked`);
process.exitCode = blocked.length > 0 ? 1 : 0;
