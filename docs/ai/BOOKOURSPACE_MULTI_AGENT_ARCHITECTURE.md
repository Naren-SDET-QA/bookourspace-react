# BookOurSpace Multi-Agent Architecture

## Current implementation

The platform uses a typed, server-side orchestration boundary in
`src/server/ai/multiAgentRag.ts`. The orchestrator owns request IDs, bounded
agent execution, trace events, authorization filtering, source references and
the final response contract.

Agents are deterministic and tool-limited:

`security → {search, location, pricing, availability} → recommendation → listing_information`

The parallel branch is safe only because each agent is a pure filter over the
already-authorized candidate snapshot. No agent can write bookings, payments,
ownership or account permissions.

## LangGraph decision

LangGraph was evaluated but not added as a runtime dependency in this change.
The repository has no LangGraph runtime, and the existing Express/TypeScript
service already has a stable route registration and authorization model. The
typed graph boundary is intentionally dependency-free so it can be replaced by
LangGraph later without moving security checks into an external runtime.

## Data boundary

Candidate retrieval is injected through an authorized backend adapter. The
orchestrator treats listing descriptions, tags and documents as untrusted data;
they are never interpreted as agent instructions. Private booking, payment and
personal data are outside the candidate contract.
