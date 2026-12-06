# BookOurSpace Phase 10 Role Authority Discovery Report

## Executive verdict

**Canonical Flutter repository: NOT ESTABLISHED.** Four relevant Flutter copies were found, but none has Git metadata, branch, remote, or commit history proving ownership. They share package identifier `com.bookmyspace.bookmyspace` and the same package name, which proves similarity only—not canonical ownership.

The trusted role source is **PARTIALLY VERIFIED locally, UNKNOWN across Flutter**. React/Express re-read `public.profiles.role` and `account_status` and use business/listing ownership records. Flutter instead reads Supabase Auth metadata and directly queries application tables. No local contract proves that Flutter’s `owners` model is the same authority as React’s `profiles`, `listings`, or `business_members` model.

Phase 9 remains blocked. No implementation was made. The LOGIN-role incident remains **POSSIBLE WRITE — UNRESOLVED**.

## Flutter repository candidates

| Candidate | Evidence | Ownership result |
|---|---|---|
| `/Users/aa/Downloads/pubspec.yaml` | Package `bookmyspace`, generic “A new Flutter project” description | Candidate/incomplete; no Git root |
| `/Users/aa/Downloads/bookmyspace (1)` | BookMySpace description, package `bookmyspace`, application ID `com.bookmyspace.bookmyspace` | No Git root, remote, branch, or history; not provably canonical |
| `/Users/aa/Downloads/bookmyspace (5)` | Same package/application ID, most complete inspected feature tree and tests | Useful audit copy only; no Git root or ownership proof |
| `/Users/aa/Downloads/bookmyspace_andriod (1)` | Same package/application ID and feature structure | Android-labelled copy; no Git root or ownership proof |

The copies have divergent dependency/configuration details, including different map dependencies and Flutter SDK constraints. That increases, rather than resolves, canonical-source uncertainty. No copy may be modified as the canonical application without owner confirmation.

## Candidate role sources

| Candidate | Evidence | Trust classification |
|---|---|---|
| Verified Supabase Auth `sub` / `auth.uid()` | React SQL policies and backend code consistently use `auth.uid()`; e.g. `supabase/migrations/20261112010000_business_ownership_phase1.sql:128-180` | VERIFIED as identity source locally |
| React `public.profiles.role/account_status` | `server.ts:2276-2365,2637-2736`; `supabase/migrations/20261104100000_profiles_private_access.sql:16-23,74-86` | PARTIALLY VERIFIED as React/SQL authority; hosted parity unknown |
| React business membership/ownership | `business_role`, `is_business_member`, `can_access_business` and `businesses.owner_user_id` in `20261112010000_business_ownership_phase1.sql:128-180,288-348` | PARTIALLY VERIFIED |
| Flutter `app_metadata` | `/Users/aa/Downloads/bookmyspace (5)/lib/features/auth/infrastructure/supabase_auth_repository.dart:195-203` | PARTIALLY VERIFIED; provider-controlled status is not established locally |
| Flutter `user_metadata` | Same file `:204-223`; owner repository `:65-83` | **UNTRUSTED** for authorization; verified mutable-client-trust risk |
| Flutter `owners` table | `/Users/aa/Downloads/bookmyspace (5)/lib/features/owner/infrastructure/supabase_owner_repository.dart:22-109` | UNKNOWN relationship to React schema and hosted authority |
| Flutter `owner_id` venue filter | `/Users/aa/Downloads/bookmyspace (5)/lib/features/owner_venues/infrastructure/supabase_owner_venue_repository.dart:35-53,142` | PARTIALLY VERIFIED as intended selector; RLS/column parity unknown |
| Local SQL owner onboarding | `supabase/migrations/20261106120000_stay_owner_onboarding_approval.sql:353-388,594-730` | PARTIALLY VERIFIED as a database workflow; Flutter does not demonstrably call it |
| Edge Function role source | No local `supabase/functions` tree | BLOCKED |

## Owner onboarding sequence

```text
Customer authenticates with Supabase Auth
        |
        v
Trusted subject = verified Auth sub / auth.uid()
        |
        +--> React/SQL path: provider request -> admin review -> approved
        |       profile/listing/property state and ownership predicates
        |
        +--> Flutter path: owner form -> metadata/owners-table checks
                (contract to React profile/business authority unresolved)
        |
        v
Privileged role and resource access must be re-read from protected backend state
        |
        v
Session refresh/revocation must remove stale UI authority
```

### React/SQL evidence

The local migration defines provider registration requests, listing/property lifecycle, admin approval actions, reviewer identity, and verified state in `20261106120000_stay_owner_onboarding_approval.sql:353-388,594-730`. React server paths re-read `profiles.role` and `account_status`, and business access checks require active membership and approved/enabled modules (`server.ts:2421-2498`). This is the strongest available local authority evidence, but hosted migration parity is not verified.

### Flutter evidence

Flutter owner creation writes `role: owner` to Auth user metadata and an `owners` row, then derives owner/admin eligibility from Auth metadata (`supabase_owner_repository.dart:22-83`). This is not enough to establish role assignment authority. It may be a separate or stale schema, and no local source proves admin approval or synchronization with React’s profile/business workflow.

## Assignment and revocation authority

- **Identity assignment:** Supabase Auth owns the subject identity; VERIFIED locally.
- **React role assignment:** database/profile/admin workflows appear authoritative; PARTIALLY VERIFIED.
- **Flutter owner assignment:** client-driven metadata and `owners` insert are present; **UNSAFE/UNKNOWN** as a canonical authority.
- **Admin assignment/revocation:** React server and SQL admin predicates exist; effective hosted behavior UNKNOWN.
- **Resource ownership:** React listings/business membership and SQL `auth.uid()` predicates are present; Flutter `owners`/`owner_id` relationship is unresolved.
- **Session/token refresh:** SDK listeners and refresh exist in Flutter; role revocation propagation is NOT VERIFIED.

## Cross-repository inconsistencies

1. Role vocabulary differs: React commonly uses `customer`, `provider`, `admin`; Flutter accepts `owner`, `venue_owner`, `institute_owner`, `administrator`, and `admin`.
2. React uses `profiles`, `listings`, `businesses`, and `business_members`; Flutter uses `owners`, `venues`, and direct `bookings` access. Equivalence is not established.
3. React derives role from server/database state; Flutter derives UI role from Auth metadata, including mutable `user_metadata`.
4. React owner approval is represented in SQL lifecycle state; Flutter owner creation does not locally demonstrate admin approval before privileged UI access.
5. Flutter repositories include fallback/sample behavior when data or columns are missing, which cannot be treated as authorization.

## Required backend/RLS enforcement

The final authority must bind every operation to verified `auth.uid()`, protected role/account state, and explicit resource ownership or business membership. RLS/RPC/backend checks must deny customer-to-owner, owner-to-admin, cross-venue, inactive-user, revoked-role, and IDOR attempts. UI role data may only improve presentation and must never bypass these checks.

## Questions and blockers

1. Which Flutter directory is owner-approved canonical, and where is its Git remote?
2. Is Flutter intended to use the React project’s `profiles/business_members/listings` schema or a separate `owners/venues` schema?
3. What exact RPC/API performs owner application, approval, role assignment, and revocation?
4. Are Auth `app_metadata` roles provider-managed, and how are they synchronized with profiles?
5. Does the deployed Flutter build call Edge Functions absent from local source?
6. Which source is authoritative for account deletion, payments, and booking access?

## Evidence needed to unblock Phase 9

- Owner confirmation of canonical Flutter repository/path and change authority.
- A local, documented role/permission API or query with field names and denial semantics.
- Proof that owner approval cannot be completed by client metadata or direct table insert.
- A local synthetic/mock contract for customer, approved owner, pending owner, admin, inactive, revoked, missing, and unknown-role states.
- Mapping of Flutter `owners/venues` to React/PostgreSQL tables, or an explicit decision that they are separate systems.
- Edge Function source/configuration if it is the intended trusted role/account boundary.

No source, SQL, migration, policy, credential, hosted resource, deployment, or infrastructure was modified.

