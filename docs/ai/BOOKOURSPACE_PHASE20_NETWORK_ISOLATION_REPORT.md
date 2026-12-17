# Phase 20 — Network Isolation Report

## Preflight

The rendered official Compose configuration contained only these published bindings:

```text
127.0.0.1:${API_GW_HTTP_PORT}:8000/tcp
127.0.0.1:${POSTGRES_PORT}:5432
127.0.0.1:${POOLER_PROXY_PORT_TRANSACTION}:6543
```

`docker compose config --quiet` passed after local-only values were supplied. Host-port checks passed for 65531, 65532 and 65529. No `0.0.0.0`, unqualified host binding, host network, firewall change, or routing change was used.

## Limitation

Because no container reached running state, Docker port inspection and LAN reachability tests could not be executed. Therefore loopback containment is configuration-validated but not runtime-proven in this attempt.

## Decision

Network isolation: INCOMPLETE. A future run must complete image pulls, inspect `docker port` for every container, test loopback health, and test the host LAN address before migrations.
