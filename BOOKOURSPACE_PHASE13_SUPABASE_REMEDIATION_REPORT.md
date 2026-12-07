# Phase 13 Supabase Remediation Report

Current project: `obkfgxjzlscungkhbyvq`, `ap-south-1`, PostgreSQL 17.11.

Local prepared search-path migration and security tests remain valid. Hosted advisor findings remain: 12 anonymous and 64 authenticated callable `SECURITY DEFINER` functions, five mutable search paths, disabled leaked-password protection, `pg_trgm` in `public`, and eight RLS-enabled/no-policy tables.

No hosted grant, RLS, Auth, extension, role, migration or data change was performed. Status: **BLOCKED BY EVIDENCE / AWAITING OWNER APPROVAL**.
