# Phase 15 Runtime Report

## Runtime discovery

- Docker CLI 29.9.2 was installed.
- Docker Desktop was installed but stopped; starting the existing application made the daemon healthy.
- Supabase CLI 2.117.0 was available.
- PostgreSQL 17.11 and pgvector were available.
- Host reported 64 GiB RAM and approximately 110 GiB free disk.
- Existing containers and services were preserved; none were stopped or removed.

## Disposable stack

An isolated Supabase project was initialized under `/tmp/bos-local-supabase.ezPARw` with temporary ports 65431–65439 because existing services occupied the default ports. Local API/Auth/Storage/Postgres containers reported healthy. The CLI exposed local API, REST, Auth, Storage and Studio URLs on the temporary port range.

Docker publishes these ports on `0.0.0.0`; therefore the stack is not proven loopback-only at the host firewall boundary. It was used only as a disposable local stack and no hosted endpoint was accessed.
