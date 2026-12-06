# BookOurSpace Phase 11 React Role Integrity Audit

## Executive conclusion

Local evidence supports `public.profiles.role` and `public.profiles.account_status` as the intended React/SQL authorization authority, but not as independently proven production authority. The model is **PARTIALLY VERIFIED**: role/status reads are consistently re-derived from profiles, self-insert is constrained to active customers, and privileged role changes are routed through protected database functions. Hosted migration parity, effective grants/policies, and every deployed route remain unverified.

The LOGIN-role incident remains **POSSIBLE WRITE — UNRESOLVED**. No source or database changes were made.

## Role and status mutation paths

| ID | Path and evidence | Enforcement boundary | Classification |
|---|---|---|---|
| RI-01 | New profile self-insert: `supabase/migrations/20261103171437_provider_registration_workflow.sql:70-82`; tightened column insert privileges in `20261104140000_restrict_profile_self_insert_columns.sql:6-13` | Authenticated subject must equal `auth.uid()` and role must be `customer`; role/email insert privileges revoked | VERIFIED locally; hosted parity UNKNOWN |
| RI-02 | Provider request creation: `20261103171437_provider_registration_workflow.sql:47-62` | Active customer may submit only their own pending request | VERIFIED locally |
| RI-03 | Provider/admin review: `20261103171437_provider_registration_workflow.sql:64-68` | `public.is_admin()` required for request update | PARTIALLY VERIFIED; helper/grants hosted state unknown |
| RI-04 | Owner approval/profile promotion: `20261106120000_stay_owner_onboarding_approval.sql:587-729` | Active admin/super-admin checks, owner/listing lifecycle checks, audit event, then profile role changes customer→provider | PARTIALLY VERIFIED; local SQL path is explicit, hosted parity unknown |
| RI-05 | Admin role/status management: `20261104160000_super_admin_role_management.sql:88-176` | Security-definer function requires active super-admin, forbids self/other super-admin changes, validates action/reason, locks target, audits mutation | VERIFIED locally as intended function design; effective hosted grants UNKNOWN |
| RI-06 | React authentication/session role resolution: `server.ts:2276-2391,2637-2754,2922-3006` | Verified identity plus fresh profile role/status; inactive/unknown roles fail closed | PARTIALLY VERIFIED |
| RI-07 | React provider listing ownership/status writes: `server.ts:4643-4809` | Session role, owner identity, admin/super-admin scope, approval transition restrictions | PARTIALLY VERIFIED; database/RLS parity required |
| RI-08 | Business ownership/member state: `server.ts:2421-2498`; `supabase/migrations/20261112010000_business_ownership_phase1.sql:128-180,288-348` | Active membership, approved/enabled business/module, owner/admin predicates | PARTIALLY VERIFIED |
| RI-09 | Profile status changes outside protected functions | Repository search found no ordinary Express profile role/status update path; SQL role/status updates are concentrated in reviewed functions/triggers | PARTIALLY VERIFIED; complete hosted inventory unavailable |

## Database protection

- Profile reads are restricted by `20261104100000_profiles_private_access.sql:72-86`; selected fields are granted to authenticated users.
- Self-profile creation is constrained to customer role and active status by `20261103171437_provider_registration_workflow.sql:70-82` and narrowed insert columns by `20261104140000_restrict_profile_self_insert_columns.sql:6-13`.
- Super-admin role/status mutation is encapsulated in `private.manage_user_access` with a public invoker wrapper, restricted EXECUTE, active super-admin check, self-change prohibition, target locking, validation, and audit insertion (`20261104160000_super_admin_role_management.sql:88-176`).
- Owner approval changes profile role only inside the reviewed onboarding workflow (`20261106120000_stay_owner_onboarding_approval.sql:692-718`) and records review state.
- Local migrations grant `SELECT, INSERT, UPDATE` on profiles to authenticated in `20261103171437_provider_registration_workflow.sql:82`, but the inspected local files do not show a general profiles UPDATE policy. RLS-effective behavior must be verified on the fully ordered local schema before relying on this as proof; hosted effective privileges are UNKNOWN.

## Backend enforcement

React does distinguish authentication from authorization: verified identity is obtained first, then profile role/status and resource ownership are checked. Examples include:

- Authenticated profile role/status: `server.ts:2276-2288,2364-2391,2655-2754`.
- Admin/owner route resolution: `server.ts:2421-2498,2896-3006`.
- Provider listing owner/admin checks and approval restriction: `server.ts:4643-4809`.
- Venue booking actor checks and ownership predicates: `src/server/venueBookingRepository.ts:39-53,143-210,233-246`.
- Payment actor/profile checks and privileged RPC boundary: `src/server/stayPayments.ts:479-513`.

These are local source facts. They do not prove deployed route registration, hosted grants, or migration parity.

## Threat analysis

| Threat | Local assessment | Classification / required test |
|---|---|---|
| Customer changes own role | Self-insert role is constrained; no ordinary update policy was found; protected functions are admin-only | PARTIALLY VERIFIED. Test direct UPDATE, insert with provider/admin, and RPC denial locally |
| Owner claims another venue | React listing writes compare owner identity; SQL uses owner/member predicates | PARTIALLY VERIFIED. Test alternate listing/business IDs across all route modules and RLS |
| Owner grants self admin | Admin role mutation requires active super-admin and forbids self-target changes | VERIFIED in local function design; test direct table/RPC paths |
| Revoked admin retains stale session | Server frequently re-reads profile status; session cache may remain client-side | PARTIALLY VERIFIED. Test revocation during active session and every admin endpoint |
| Direct API bypasses frontend | Express endpoints contain independent checks, but full endpoint inventory and hosted path are incomplete | PARTIALLY VERIFIED |
| Service-role bypasses ordinary RLS | Server intentionally enters service-role context for bounded operations | PARTIALLY VERIFIED. Prove actor authorization before every bypass and narrow RPC grants |
| Client-supplied role escalation | React authentication path rejects requested admin role and re-reads profile; local-dev path is explicitly special | PARTIALLY VERIFIED. Test production configuration cannot enable local-dev session behavior |

## Severity and remediation

1. **RI-P0 — hosted authority unverified.** Obtain a read-only migration/grant/policy inventory before production sign-off. Do not assume local SQL is deployed.
2. **RI-P1 — profile mutation surface needs local effective-schema proof.** Confirm ordered local RLS, column privileges, triggers, and function EXECUTE privileges with a disposable stack; add direct customer update/insert denial tests.
3. **RI-P1 — endpoint completeness.** Build a route-to-authority matrix for all admin, owner, booking, payment, advertising, and account operations; add direct API negative tests.
4. **RI-P1 — stale role revocation.** Add tests proving profile suspension/demotion removes privileged access without requiring a UI restart.
5. **RI-P2 — vocabulary/schema alignment.** Keep React `customer/provider/admin` separate from Flutter’s unresolved role vocabulary until a canonical cross-platform contract exists.

## Required tests before implementation

- Customer cannot insert/update `role`, `account_status`, `is_super_admin`, ownership, or approval fields.
- Non-admin cannot update provider requests or approve listings.
- Provider cannot claim, transfer, or read another provider’s venue/business/booking.
- Admin can perform only explicitly scoped operations; non-super-admin cannot alter global roles/modules.
- Suspended or demoted admin is denied on fresh and already-issued sessions.
- Service-role operations require a verified actor and cannot be reached anonymously.
- All results pass on a complete disposable local schema, with rollback reviewed before any migration proposal.

## Final answer to authority question

React may treat `profiles.role/account_status` as the **intended local authority**, because local reads, RLS predicates, protected functions, and backend checks consistently use them. It cannot be treated as a fully authoritative production source based on local evidence alone until migration parity, effective grants/policies, hosted role state, and deployed route behavior are independently verified.

