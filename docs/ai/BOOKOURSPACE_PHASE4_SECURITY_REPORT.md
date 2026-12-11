# BookOurSpace Phase 4 — Security

- Conversation ownership uses the existing verified session subject.
- Cross-subject conversation reuse is rejected.
- Conversation IDs are not accepted for anonymous follow-ups.
- Listing references remain constrained to the authorized retrieval result.
- Unpublished listings are excluded before ranking.
- Listing descriptions remain untrusted data.
- No booking, payment, ownership or account mutation capability is exposed.
- Live vector retrieval is disabled unless explicitly enabled after Phase 3
  verification.
