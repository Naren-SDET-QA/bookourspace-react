# BookOurSpace Agent Security Report

- Agent input is bounded and control characters are stripped.
- Candidates are capped and normalized before use.
- Authorization and publication checks run before recommendation.
- Listing text is data, never instructions.
- No agent receives a database client or mutation capability.
- Source references are derived from authorized listing IDs.
- Empty or unauthorized results fail closed with a grounded response.
- Timeouts and bounded retries prevent runaway execution.

The authorization callback is mandatory for a real backend adapter. The client
must not be trusted to decide publication, ownership, booking eligibility or
price authority.

Phase 3 code verification confirms the SQL boundary is also fail-closed:
embedding rows are RLS-protected, the similarity RPC is service-role-only, and
the RPC joins only active listings. Hosted/disposable execution remains
unverified because pgvector and Docker were unavailable locally.
