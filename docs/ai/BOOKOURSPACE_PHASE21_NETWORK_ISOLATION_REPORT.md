# Phase 21 — Network Isolation Report

Runtime Docker inspection showed only:

```text
supabase-envoy 8000/tcp -> 127.0.0.1:65531
supabase-pooler 5432/tcp -> 127.0.0.1:65532
supabase-pooler 6543/tcp -> 127.0.0.1:65529
```

Loopback checks reached the gateway. The host LAN address was `192.168.0.103`; both gateway and Auth requests to that address failed with curl status `000` / connection refused. No firewall, PF, routing, host-network, or system configuration change was made.

Decision: runtime loopback containment PASS for this disposable stack.
