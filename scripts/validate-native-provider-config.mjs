import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const expectedPackage = 'com.bookourspace.app';
const result = [];
const add = (name, status, detail) => result.push({ name, status, detail });

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

const gradle = fs.readFileSync(path.join(root, 'android/app/build.gradle'), 'utf8');
add('android application ID', gradle.includes(`applicationId "${expectedPackage}"`) ? 'PASS' : 'BLOCKED', expectedPackage);

const google = path.join(root, 'android/app/google-services.json');
if (!fs.existsSync(google)) {
  add('Firebase Android configuration', 'BLOCKED', 'android/app/google-services.json is not present');
} else {
  try {
    const config = readJson(google);
    const clients = Array.isArray(config.client) ? config.client : [];
    const match = clients.some((client) => client?.client_info?.android_client_info?.package_name === expectedPackage);
    add('Firebase Android configuration', match ? 'PASS' : 'BLOCKED', match ? 'package matches application ID' : 'no client package matches application ID');
  } catch {
    add('Firebase Android configuration', 'BLOCKED', 'google-services.json is not valid JSON');
  }
}

const project = fs.readFileSync(path.join(root, 'ios/App/App.xcodeproj/project.pbxproj'), 'utf8');
add('iOS bundle ID', project.includes(`PRODUCT_BUNDLE_IDENTIFIER = ${expectedPackage};`) ? 'PASS' : 'BLOCKED', expectedPackage);

const assetlinks = path.join(root, 'public/.well-known/assetlinks.json');
if (!fs.existsSync(assetlinks)) add('Android hosted association artifact', 'BLOCKED', 'local assetlinks.json is absent');
else {
  try {
    const entries = readJson(assetlinks);
    const match = entries.some((entry) => entry?.target?.package_name === expectedPackage && Array.isArray(entry?.target?.sha256_cert_fingerprints) && entry.target.sha256_cert_fingerprints.every((v) => /^[0-9A-F]{2}(:[0-9A-F]{2}){31}$/i.test(v)));
    add('Android local association artifact', match ? 'PASS' : 'BLOCKED', match ? 'package and non-placeholder fingerprint present' : 'package or certificate fingerprint is invalid');
  } catch { add('Android local association artifact', 'BLOCKED', 'assetlinks.json is not valid JSON'); }
}

const aasa = path.join(root, 'public/.well-known/apple-app-site-association');
if (!fs.existsSync(aasa)) add('Apple hosted association artifact', 'BLOCKED', 'AASA is absent until Team ID is supplied');
else {
  try {
    const data = readJson(aasa);
    const apps = [...(data.applinks?.details || []).flatMap((d) => d.appIDs || (d.appID ? [d.appID] : []))];
    const match = apps.includes(`${process.env.APPLE_TEAM_ID || '__missing__'}.${expectedPackage}`);
    add('Apple local association artifact', match ? 'PASS' : 'BLOCKED', match ? 'Team ID and bundle ID match' : 'APPLE_TEAM_ID is missing or AASA appID does not match');
  } catch { add('Apple local association artifact', 'BLOCKED', 'AASA is not valid JSON'); }
}

for (const item of result) console.log(`${item.status}\t${item.name}\t${item.detail}`);
if (result.some((item) => item.status === 'BLOCKED')) process.exitCode = 2;
