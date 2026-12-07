# CLI-001 — Evidence Checklist

Purpose: evidence package for an investigation-only Supabase Support request. No hosted action is authorized.

## Confirmed before submission

- [x] Project ref, region and database version recorded.
- [x] Current containment recorded: `cli_login_postgres` is NOLOGIN.
- [x] Residual membership recorded: member of `postgres`, `set_option=true`.
- [x] No active suspect-role session observed at the verification time.
- [x] Local repository/CI dependency search completed with no configured dependency found.
- [x] Provider log limitation documented: queried logs did not expose lifecycle events.
- [x] No secrets, passwords, JWTs or connection strings included.
- [x] Existing Support draft is investigation-only and requests no changes.

## Attach or preserve as redacted evidence

- [ ] Timestamped role attributes and membership output.
- [ ] Database, schema, table, routine privilege and ownership output.
- [ ] Active-session output with sensitive addresses/application metadata redacted.
- [ ] Immediate NOLOGIN change timestamp and owner-controlled verification record.
- [ ] CLI version and approximate invocation time; no CLI credential or database URL.
- [ ] Provider log query windows and zero-match result.
- [ ] Local dependency-search scope and result.
- [ ] Prior DROP ROLE request ID/status, if any; do not retry it.
- [ ] Recovery/containment decision and owner contact.

## Provider answers required

- [ ] Creation origin and request lifecycle.
- [ ] Provider-managed dependency/recreation behavior.
- [ ] Historical authentication, SET ROLE and database activity, if retained.
- [ ] Membership/grant lifecycle.
- [ ] Previous deletion outcome.
- [ ] Supported cleanup operator and exact endpoint/procedure.
- [ ] Operational impact and post-change observation guidance.

## Safety gates

- [ ] Do not connect as `cli_login_postgres`.
- [ ] Do not run passwordless linked CLI database commands.
- [ ] Do not run DROP, ALTER, REVOKE, GRANT or SET ROLE.
- [ ] Do not call the Management API cleanup endpoint under CLI-001.
- [ ] Keep the role NOLOGIN while evidence is pending.

