# Phase 17 Network Containment Report

## Decision: FAIL

The disposable stack remained stopped until testing was authorized by the local task. When recreated for local Auth checks, Docker bindings were verified with `docker ps` and exposed API/database/Studio/Mailpit/analytics ports as `0.0.0.0`. The API returned HTTP 200 via both loopback and the host LAN address. No Docker Compose override, Supabase CLI setting, firewall/PF rule, routing change, VM, or namespace change was applied.

The installed Supabase CLI has no supported host-bind override for these published ports. Strict local network containment remains unresolved.
