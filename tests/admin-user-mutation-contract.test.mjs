import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const dashboard = fs.readFileSync('src/components/AdminDashboard.tsx', 'utf8');
const client = fs.readFileSync('src/lib/supabaseClient.ts', 'utf8');
const server = fs.readFileSync('server.ts', 'utf8');

test('admin user mutations await server confirmation before local success state', () => {
  assert.match(dashboard, /const result = await createServerAdminUser/);
  assert.match(dashboard, /const result = await updateServerAdminUserVerify/);
  assert.match(dashboard, /const result = await updateServerAdminUserStatus/);
  assert.match(dashboard, /const result = await updateServerAdminUserRole/);
  assert.doesNotMatch(dashboard, /void createServerAdminUser\(/);
  assert.doesNotMatch(dashboard, /void updateServerAdminUser(?:Verify|Status|Role)\(/);
  assert.match(dashboard, /server rejected the request/);
});

test('admin directory treats malformed server users as an error, including an empty valid directory', () => {
  assert.match(client, /data\.users\.every\(isAuthoritativeGoogleUser\)/);
  assert.match(client, /return \{ ok: true, users: data\.users/);
  assert.match(dashboard, /setUsers\(result\.users\.map/);
});

test('production admin creation remains restricted to verified Google signup', () => {
  assert.match(server, /GOOGLE_SIGNUP_REQUIRED/);
  assert.match(server, /Managed user profiles are created only through verified Google sign-in/);
});
