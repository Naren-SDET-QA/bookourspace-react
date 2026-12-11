# BookOurSpace Phase 4 — Conversational AI

Added an in-memory, bounded conversation state store for development/runtime
coordination. State is keyed by the server-verified subject, expires after 30
minutes, is capped at 1,000 conversations, and stores only query/filter context
needed for follow-ups. Conversation content is not persisted to PostgreSQL.

Follow-up filters merge into prior state so a second turn such as “my budget is
₹2 lakh” changes only the budget constraint. A conversation ID without a
verified subject is rejected. Telugu and English clarification responses are
supported.

Live vector retrieval remains behind `BOS_ENABLE_LIVE_RAG=1`.
