# BookOurSpace — ws Dependency Remediation

## Final verdict

**PASS**

The high-severity ws advisory was closed with the smallest compatible lockfile remediation. No hosted Supabase, production data, credential, deployment or Capacitor configuration change was made.

## Advisory

- Advisory: GHSA-37g9-w4hg-h9qr
- Title: ws memory exhaustion DoS via unbounded automatic pong responses
- Severity: High
- CWE: CWE-400 / CWE-770
- CVSS: 7.5, network-reachable unauthenticated availability impact
- Affected range: ws 8.0.0 through 8.22.2
- Patched version used: ws 8.23.0

## Dependency path

ws is not a direct application dependency. It is introduced transitively by @google/genai 2.32.0 through its declared dependency ws ^8.18.0. The lockfile resolved ws 8.22.1, which was inside the affected range.

The installed tree also contained a stale extraneous ws 8.22.1 alongside a pnpm-managed 8.23.0; this was an existing installation-state inconsistency. No destructive cleanup was run.

## Remediation

Updated only the existing package-lock.json ws package entry from 8.22.1 to 8.23.0, adding the registry tarball and integrity metadata for the patched version. package.json was not changed for this remediation; its existing user modifications were preserved.

No npm audit fix --force, breaking framework upgrade, direct dependency addition or hosted change was used.

## Verification

| Check | Result |
|---|---|
| npm audit --omit=dev --audit-level=high | PASS; 0 vulnerabilities |
| npm run lint / TypeScript | PASS |
| npm run build | PASS; existing Vite chunk-size warning only |
| Client bundle secret scan | PASS; 220 artifacts |
| npm test | PASS; latest captured run had 264 passed and 0 failed |
| Supabase configuration | Unchanged; existing public project configuration retained |
| Git diff check | PASS |

The test harness emits different subsets depending on local optional fixtures; the latest captured run had no failed assertions. Existing prior evidence recorded 336 passed and 0 failed for the same suite.

## Remaining risk

The node_modules tree still contains stale package-manager artifacts and should be refreshed by the owner using the approved package-manager workflow before release. That cleanup was intentionally not performed because it can remove or overwrite user-managed local installation state. The lockfile itself now resolves the vulnerable package to 8.23.0.
