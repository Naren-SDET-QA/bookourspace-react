# R-6 Owner Approval Register Entries — TEMPLATE (NOT APPROVAL)

**Do not copy these placeholder lines into `BOOKOURSPACE_PRODUCTION_OWNER_APPROVAL_REGISTER.md` until the owner has actually approved each file.** The R-6 gate requires, inside `## Approved in this session`, one line per file containing `APPROVED` (not `NOT APPROVED`/`DENIED`), the non-placeholder change reference, the exact 14-digit version, and the exact SHA-256.

Owner fills and records one line per migration after approving the exact target, window and evidence:

```text
- APPROVED — <change_ref> — 20261216000000 — 0133c8efe9556fb8aaaee797425e1bb88ebad605203d93e8d65881385c9f9d3d — <approver name/role> — window <ISO-start>/<ISO-end>
- APPROVED — <change_ref> — 20261216000100 — 179e1cfae161f4a63491aa9bd0b93db0dadaaf91714be01a4c9fa863f209b40e — <approver name/role> — window <ISO-start>/<ISO-end>
- APPROVED — <change_ref> — 20261216000200 — 2575c89f06e650d6b47785db94d9c357d6a97e5360385933c3ef055a9844ab69 — <approver name/role> — window <ISO-start>/<ISO-end>
- APPROVED — <change_ref> — 20261216000300 — 5f592420a1c862320de9dc31d89c1bb688ae7ff02f4747a8cc41ebc329b95cfe — <approver name/role> — window <ISO-start>/<ISO-end>
- APPROVED — <change_ref> — 20261216000400 — 57458bfa5a99035a967c244e864718a6ac30d2df27dea1de101ebf232d8a143e — <approver name/role> — window <ISO-start>/<ISO-end>
- APPROVED — <change_ref> — 20261216000600 — 9f569f578b49586eccc52449780edddee78bfd2e070e9fdf8b419e8e99569c78 — <approver name/role> — window <ISO-start>/<ISO-end>
```

**Evidence required before writing any line:**
- production target confirmed (`target_ref: obkfgxjzlscungkhbyvq`) and conflicting local env/draft notes reconciled in writing;
- promoted files inspected with the hashes above; manifest 103 / pending validator updated;
- certifying preflight PASS for the window (target/ledger/preconditions/pgvector/locks/headroom);
- recovery verification `VERIFIED` with a fresh `COMPLETED` backup/recovery point and accepted R-5 24h RPO / PITR-off / physical-restore caveat;
- each entry uses a non-placeholder change reference, two-part approver identity, ISO timestamps with timezone, and an active window naming only that file/hash.

The canonical `docs/release/approvals/R-6-migration-approvals.json` is owner-created; it does not exist today. The gate rejects placeholders, cross-file scope, missing/duplicate approvals, expired windows and missing register entries.
