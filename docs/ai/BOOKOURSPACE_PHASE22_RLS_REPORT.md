# Phase 22 — RLS and Authorization Report

## PASS

- User A live REST booking read returned HTTP 200 with A's booking.
- User B live REST booking read returned HTTP 200 with an empty result.
- User B update/delete requests returned HTTP 204 but did not change or remove A's row; a subsequent A read still returned the original record.
- Authenticated REST access to `ai_listing_embeddings` returned HTTP 403.
- The embedding table grants remained service-role-only.
- No production endpoint was accessed.

## NOT TESTED

Live profile, conversation/message, listing-owner write, and full booking insert authorization matrices were not completed. They require a running application server/session verifier and additional disposable fixtures.
