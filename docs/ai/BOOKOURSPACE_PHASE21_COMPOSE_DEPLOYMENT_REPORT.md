# Phase 21 — Compose Deployment Report

## Result

The official Supabase Compose baseline was resumed under project `bos-phase21` using the existing temporary directory `/tmp/bos-phase20-manual-1797069750`. All required images completed pulling and the stack started without touching existing projects.

Versions started included PostgreSQL 17.6.1.136, GoTrue v2.199.0, PostgREST v14.18, Storage API v1.98.7, Realtime v2.177.1, Studio 2026.11.30, Supavisor 2.10.2, Envoy v1.39.6, and Edge Runtime v1.79.2.

The stack was later stopped with project-scoped `docker compose down --volumes --remove-orphans`. Zero Phase 21 containers, networks, or volumes remained; 71 pre-existing running containers remained.

## Limitation

The edge-functions helper repeatedly restarted because this reduced manual baseline did not include its expected function runtime configuration. It was not a published service and did not affect PostgreSQL/Auth/REST/Storage tests.
