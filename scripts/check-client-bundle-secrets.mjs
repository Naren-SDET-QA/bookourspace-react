#!/usr/bin/env node
/**
 * Fail closed if a production browser artifact contains a privileged secret.
 * This is local-only: it reads dist/ and never prints matching content.
 */
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const dist = path.join(root, 'dist');
if (!fs.existsSync(dist)) {
  console.error('BLOCKED: dist/ is absent; run the production build first.');
  process.exit(2);
}

const files = [];
function visit(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) visit(full);
    else if (/\.(?:js|mjs|cjs|map|html)$/.test(entry.name)) files.push(full);
  }
}
visit(dist);

const patterns = [
  /sb_secret_[A-Za-z0-9_-]{8,}/,
  /SUPABASE_SERVICE_ROLE_KEY\s*[:=]/i,
  /SUPABASE_SECRET_KEY\s*[:=]/i,
  /(?:VITE|PUBLIC)_[A-Z0-9_]*(?:SECRET|PASSWORD|SERVICE_ROLE|HMAC|PRIVATE)/i,
  /postgres(?:ql)?:\/\/[^\s"']+:[^\s"'@]+@/i,
];
const findings = [];
for (const file of files) {
  const source = fs.readFileSync(file, 'utf8');
  if (patterns.some((pattern) => pattern.test(source))) {
    findings.push(path.relative(root, file));
  }
}

if (findings.length) {
  console.error(`FAIL: privileged credential pattern found in ${findings.length} browser artifact(s)`);
  for (const file of findings) console.error(`  ${file}`);
  process.exit(1);
}

console.log(`PASS: scanned ${files.length} browser artifact(s); no privileged credential pattern found`);
