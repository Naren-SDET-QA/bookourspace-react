# BookOurSpace — Phase 68 Release Range Review

**Date:** 2026-12-13
**Repository:** `/Users/aa/Downloads/bookourspace-react`
**Branch:** `feat/universal-gps-tracking`
**HEAD at review:** `f428ced66204c0a17b8353a225abe5461dfc1837`
**Published base:** `origin/feat/universal-gps-tracking` = `c52aaafa2b3046d1a9038ceb89234eed540aeffb`
**Default branch:** `main` (no common ancestor with this branch)
**Verdict:** review required before publication; **no push, merge, rebase, cherry-pick or force-push was performed.**

## 1. Exact lineage (measured; +3 Phase 68 commits since)

```
origin/feat/universal-gps-tracking  c52aaaf  (merge-base)
  └─ 85 local commits (linear, 0 merges)
       f428ced  HEAD
```

| Check | Result |
|---|---|
| `git rev-list --left-right --count origin/feat/...HEAD` | `0  85` at review (`0  88` after the three Phase 68 commits) — 0 behind; publishing is a **fast-forward** |
| `git merge-base HEAD origin/feat/...` | `c52aaaf` (exit 0) |
| `git merge-base HEAD origin/main` | exit 1 — **no common ancestor** |
| GitHub compare `main...feat/universal-gps-tracking` | **HTTP 404** “No common ancestor between main and feat/universal-gps-tracking” |
| Branch protection | neither `main` nor the feature branch is protected |
| Commit authors / dates | single author, 2026-12-06 → 2026-12-13 |

Local `main` (`3230675`) *does* share ancestry with HEAD (merge-base `7c52b8cc`), but local
`main` is not `origin/main`; the remote default branch was rewritten
(`origin/backup/main-before-author-rewrite` preserves the pre-rewrite tip).

## 2. What the 85 commits contain

Classified by conventional-commit type: **35 feat · 17 fix · 20 docs · 7 test · 3 chore ·
2 ci · 1 refactor**.

| Group | Count | Detail |
|---|---|---|
| Product features | 35 | Function Hall styles 3/4/5 (~15), Classes Style 4/5, Movies Style 4, Hotels/Halls parity, AI RAG Phase 8, distributed rate limiting, simple local auth, magic-link email |
| Feature fixes | 17 | Classes ×7, Function Hall, Movies, Stays, Admin, UI, AI/R-1 |
| Documentation / evidence | 20 | Phase 66/67/38 release records and inventories |
| Tests | 7 | e2e/pg/classes/platform/db/release/R-1 |
| Chores / CI / refactor | 6 | artefact ignores, tracked-artifact removal, signing/secret CI hardening, address book refactor |

Security/release-relevant commits in the range: `c4f8c70` (security hardening), `78c96cb` (DB
money guards), `aeafe45` (CI signing/secret gates), `8972508` (migration idempotency), plus the
Phase 66/67 documentation commits.

Full range diff `c52aaaf..HEAD`: **721 files, +57,729 / −3,336**. It is **not** a
security-only delta; documentation/evidence is roughly half of the file churn.

## 3. Can a security-only branch be produced? (measured, not assumed)

Method: `git archive c52aaaf` extracted to `/tmp`, then `git diff <c>^ <c>` applied with
`git apply --check` (no worktree or cherry-pick created).

| Commit | Whole-commit apply | Conflicts |
|---|---|---|
| `c4f8c70` | **FAILS** | `server.ts`, `src/App.tsx`, `src/components/SupabaseAuthModal.tsx` (pre-image already rewritten by 7 and 14 range commits respectively) |
| `78c96cb` | **applies cleanly** | — |
| `8972508` | **applies cleanly** | — |
| `aeafe45` | **FAILS** | `android-release.yml` and one test file do not exist at the base; `ci.yml`/`playwright.config.ts` diverge |

Resolving `c4f8c70` wholesale is **+956 / −538** across three files, most of it product UI.
So:

- **DB-only slice is feasible**: `c52aaaf` + `78c96cb` + `8972508` + the migration/manifest
  working-tree edits (including pending migration #13) apply mechanically.
- **App-level security slice is not mechanically minimal**: it depends on feature code that
  only exists in the 85-commit range.
- `aeafe45` is feasible only as a hand-port of its add-only files.

## 4. Remote/main comparison

- 57 of `origin/main`’s 87 patch-ids have an exact equivalent patch on the branch; the
  release-critical security fixes on `main` (server-only visibility writes, QR pass
  verification, session/admin hardening, log redaction, media sanitization, AI preview
  isolation, stay write-after-commit) are all present on the branch by patch-id or line match.
- The only main-only deltas are **superseded CI ergonomics** (`gitleaks` invocation,
  Postgres setup). `aeafe45` replaced them with a stricter pinned, checksum-verified scan.
- Two main commits are not patch-equivalent and should be reviewed with the merge decision:
  `4d351a3` (stay projection) and `0933a8a` (anon-query containment).

## 5. Worktree at review

- 42 modified + 135 untracked = 177 paths at review start; 46 of those had been staged by the
  earlier Phase 68 pass without a commit (including `eslint.config.js`, which `npm run lint`
  requires). This pass re-staged the final reviewed bytes and committed them (§9 of the report).
- **Not** release-relevant and gitignored: ~500 `test-results-*` directories, `.local/` (28 GB),
  `.agents/`, `.code-graph/`, `.env`/`.env.local`, logs.
- Secret scan of every pending path (JWT/`service_role`/private key/`AKIA`/`sk_live_`/`rzp_live_`
  /`ghp_` patterns): no credentials. Production project ref `obkfgxjzlscungkhbyvq` appears in
  documentation (identifier, not a secret); the target ref in `supabase/backup/react-target.conf`
  and the production guard is a configuration identifier.

## 6. Recommendation

1. **Owner designates the approved release range.** The branch name and commit count are not
   approval.
2. **If the whole range is approved:** publish it as a fast-forward (no rewrite), after the
   gates; describe it as a feature release, not a minimal security patch.
3. **If only remediation is approved:** create the DB-only slice (`78c96cb` + `8972508` +
   migration package) which applies cleanly; re-implement `c4f8c70`/`aeafe45` on the approved
   base with a full test run.
4. **`origin/main` integration is a separate decision** (unrelated histories, 98 main-only
   commits, branch protection absent).
5. No push, merge, rebase, reset, clean, amend or force-push has been performed; no remote ref
   was updated (`origin/feat/universal-gps-tracking` still points at `c52aaaf`).
