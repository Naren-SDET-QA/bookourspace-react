# Phase 21 — Auth, RLS and Storage Report

Live disposable Auth evidence:

| Check | Result |
|---|---:|
| Account A signup | HTTP 200 |
| Account B signup | HTTP 200 |
| A authenticated user endpoint | HTTP 200 |
| B authenticated user endpoint | HTTP 200 |
| A logout | HTTP 204 |
| A token reuse after logout | HTTP 403 |
| Anonymous AI embeddings REST read | HTTP 401 |
| AI embedding table anonymous privilege | denied |
| AI embedding table authenticated privilege | denied |
| AI embedding table service-role privilege | granted |

Storage and booking cross-user flows were not completed in this run. Repository policy-contract tests remain passing, but they are not a substitute for live account-level Storage/RLS evidence.

The temporary stack enabled Auth auto-confirm because the manually reduced official baseline omitted the mail service. This change was confined to the disposable Compose file.
