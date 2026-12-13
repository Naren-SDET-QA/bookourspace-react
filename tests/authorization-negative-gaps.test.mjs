import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const server = read('server.ts');
const roleManagement = read('supabase/migrations/20261104160000_super_admin_role_management.sql');
const profileInsert = read('supabase/migrations/20261104140000_restrict_profile_self_insert_columns.sql');
const ownership = read('supabase/migrations/20261112010000_business_ownership_phase1.sql');
const closure = read('src/server/accountClosureApi.ts');
const payments = read('src/server/stayPayments.ts');
const localDev = read('src/server/localDevSessionPolicy.ts');

test('direct customer profile role mutation is denied by the local profile contract', () => {
  assert.match(profileInsert, /auth\.uid\(\)\s*=\s*id/);
  assert.match(profileInsert, /role\s*=\s*'customer'/);
  assert.match(profileInsert, /revoke\s+insert\s+\(email, role\)/i);
  assert.match(roleManagement, /revoke all on function private\.manage_user_access/);
  assert.match(roleManagement, /grant execute on function public\.manage_user_access[^;]*to authenticated/si);
});

test('customer cannot escalate to owner or admin through the React session path', () => {
  assert.match(server, /const requested = String\(req\.body\?\.role \|\| 'customer'\)/);
  assert.match(server, /requested === 'super_admin'/);
  assert.match(server, /requested === 'admin'/);
  assert.match(server, /requested === 'provider'/);
  assert.match(server, /when \$1 = 'super_admin' then p\.is_super_admin is true/);
  assert.match(server, /role === 'super_admin' && profile\.is_super_admin !== true/);
  assert.match(server, /profile\.account_status !== 'active'/);
  assert.match(server, /decideLocalDevSession\(/, 'local sign-in must use the shared policy');
  assert.match(server, /isLoopbackAddress\(req\.socket\?\.remoteAddress\)/, 'local sign-in must be loopback-only');
  assert.match(localDev, /nodeEnv !== 'development' && nodeEnv !== 'test'/, 'local sign-in must be limited to development/test');
  assert.match(localDev, /devAuthOptIn \|\| ''\) !== '1'/);
  assert.match(localDev, /LOCAL_DEV_LOOPBACK_ONLY/);
});

test('unauthorized account status changes require the protected admin function', () => {
  assert.match(roleManagement, /profile\.account_status = 'active'/);
  assert.match(roleManagement, /profile\.is_super_admin is true/);
  assert.match(roleManagement, /if target\.is_super_admin then/);
  assert.match(roleManagement, /p_target_user_id = actor_id/);
  assert.match(roleManagement, /account_status = case p_action/);
});

test('owner access is bound to the selected business and resource owner', () => {
  assert.match(server, /BUSINESS_CONTEXT_REQUIRED/);
  assert.match(server, /BUSINESS_ACCESS_DENIED/);
  assert.match(server, /res\.locals\.businessContext/);
  assert.match(ownership, /business_members/);
  assert.match(server, /business_members[\s\S]{0,500}user_id = \$1/);
});

test('active-session role revocation is rechecked from the profile before privileged work', () => {
  const profileChecks = [...server.matchAll(/profile\.account_status !== 'active'/g)];
  assert.ok(profileChecks.length >= 3, 'privileged route families must re-read active status');
  assert.match(server, /select role, account_status from public\.profiles where id = \$1::uuid/);
  assert.match(server, /verifySessionTokenFromRequest\(req\)/);
});

test('service-role boundaries require an already-authorized actor and active profile', () => {
  const profileCheck = payments.indexOf("currentProfile.rows[0]?.account_status !== 'active'");
  const serviceRoleAfterCheck = payments.indexOf("SET LOCAL ROLE service_role", profileCheck);
  assert.ok(profileCheck > 0);
  assert.ok(serviceRoleAfterCheck > profileCheck);
  assert.match(payments, /const session = deps\.verifySession\(req\)/);
  assert.match(payments, /session\.role === 'admin' \|\| session\.role === 'provider'/);
  assert.match(payments, /currentProfile\.rows\[0\]\?\.account_status !== 'active'/);
  assert.match(payments, /request\.jwt\.claims/);
});

test('account deletion is subject-bound and does not accept a target user from the request', () => {
  assert.match(closure, /verified\.id/);
  assert.match(closure, /p_owner_id: verified\.id/);
  assert.doesNotMatch(closure, /req\.body\?\.(user|userId|owner|ownerId)/i);
  assert.match(closure, /RECENT_GOOGLE_AUTHENTICATION_REQUIRED/);
});

test('billing records and cycle mutations require the current admin session', () => {
  const recordsStart = server.indexOf("app.get('/api/billing/records'");
  const cycleStart = server.indexOf("app.post('/api/billing/run-cycle'");
  assert.ok(recordsStart > 0 && cycleStart > recordsStart);
  const billingBlock = server.slice(recordsStart, server.indexOf('// 6. POST AI Quick Book Concierge Endpoint', cycleStart));
  assert.match(billingBlock, /verifySessionTokenFromRequest/);
  assert.match(billingBlock, /hasCurrentAdminSession/);
  assert.match(billingBlock, /FORBIDDEN_ADMIN_ONLY/);
});
