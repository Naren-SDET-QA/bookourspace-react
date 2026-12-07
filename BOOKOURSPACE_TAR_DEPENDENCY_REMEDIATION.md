# BookOurSpace — TAR Dependency Remediation

Date: 2026-12-03 (Asia/Kolkata)
Repository: `/Users/aa/Downloads/bookourspace-react`

## Final verdict

**PASS** for this dependency-remediation scope. The npm audit is clean, the vulnerable transitive package is no longer installed, and all requested local compatibility gates pass. No hosted Supabase, credential, production-data, deployment, reset, clean, stash, commit, or push operation was performed.

## Advisory and dependency path

The original audit reported `tar@7.5.24` with one high-severity advisory set covering:

- `GHSA-25mm-r35j-6hgm` — `UnpackSync` deadlock after a failing entry
- archive extraction symlink/path traversal and containment issues, including `GHSA-mhqm-4...` family advisories
- PAX/header parsing and archive framing issues
- path-reservation resource exhaustion and decompression/resource-limit issues

The npm audit ranges were principally `<8.0.0`; the resource-exhaustion advisory also covered `<8.0.2`. npm reported the vulnerable package as non-direct, with the dependency path:

```text
@capacitor/cli@8.6.0
└── tar@7.5.24
```

`@capacitor/cli@8.6.0` declares `tar: ^7.5.3`. The npm registry has no patched `7.x` release after `7.5.24`; the patched release available for the reported ranges is `tar@8.0.2`.

## Remediation

Added the narrow npm override below to `package.json` and regenerated `package-lock.json`:

```json
{
  "overrides": {
    "@capacitor/cli": {
      "tar": "8.0.2"
    }
  }
}
```

This preserves `@capacitor/cli@8.6.0` and all Capacitor native packages at 8.6.0. The resulting graph is:

```text
@capacitor/cli@8.6.0
└── tar@8.0.2 overridden
```

No `--force` upgrade was used, and no major Capacitor upgrade was introduced. The override is the smallest change that removes the advisory while preserving the existing Capacitor 8 architecture.

## Verification results

| Check | Result |
|---|---|
| `npm audit --audit-level=high` | PASS — 0 vulnerabilities |
| `npm ls tar @capacitor/cli --all` | PASS — `tar@8.0.2` under CLI 8.6.0 |
| `npm run lint` / TypeScript | PASS — exit 0 |
| `npm test` | PASS — 597 tests, 596 passed, 0 failed, 1 skipped |
| `npm run build` | PASS — exit 0 |
| `node scripts/check-client-bundle-secrets.mjs` | PASS — 221 artifacts, no privileged credential pattern |
| `node supabase/tests/migration_manifest.mjs` | PASS — baseline + 87 migrations, unique versions and SHA-256 match |
| `npx cap --version` | PASS — 8.6.0 |
| `npx cap doctor` | PASS — iOS and Android reported “looking great” |

The one skipped test remains the pre-existing PostgreSQL-only provider-approval test in the database-free test server; the disposable PostgreSQL tests executed successfully as part of the suite.

## Remaining risks

- Capacitor CLI 8.6.0 declares a `^7.5.3` tar range, while this remediation forces `8.0.2`. The full unit suite, production build, npm graph, and Capacitor Doctor pass, but future Capacitor CLI upgrades must revalidate or replace this override.
- `cap doctor` reports that npm install scripts are blocked for five packages in this environment. This did not affect the requested checks, but native/runtime workflows should use the repository’s approved install-script policy before release.
- Existing hosted production blockers remain outside this task’s scope and are unchanged.

## Files changed by this remediation

- `package.json` — added the narrow Capacitor CLI `tar@8.0.2` override.
- `package-lock.json` — regenerated consistently with the override.
- `BOOKOURSPACE_TAR_DEPENDENCY_REMEDIATION.md` — this evidence report.

All other dirty worktree changes were preserved.
