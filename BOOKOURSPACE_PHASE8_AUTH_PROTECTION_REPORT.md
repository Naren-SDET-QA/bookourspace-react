# Phase 8 Auth Protection Report

## Finding

Supabase security checks report leaked-password protection disabled. This is a hosted Auth configuration finding; the React repository cannot safely enable it through local code or SQL.

## Required owner action

An authorized Supabase project owner must enable leaked-password protection in the project’s Auth password-security settings using the provider-supported Dashboard/API flow. No credential or Auth setting was changed in Phase 8.

## Verification

After approval and change, record the redacted setting state, timestamp, project ref, and provider confirmation. Verify password signup/reset behavior with a non-production test account and confirm no secrets or user credentials enter logs. The setting must be rechecked in Supabase security advisors.

## Current status

BLOCKED / OWNER APPROVAL REQUIRED. No hosted fix is claimed.
