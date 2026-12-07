# BOOKOURSPACE AGENT 2 — Email configuration

Date: 2026-11-30  
HEAD: `6c3fb058f53908ec2f6a6f45c0f5e0b3d36940e0`

**Verdict: fail-closed configuration and templates PASS locally. Booking flows still do not send mail. Production delivery UNVERIFIED.**

---

## 1. Configuration

Module: `src/server/transactionalEmail.ts`.

| Input | Behaviour |
|---|---|
| `BOS_TRANSACTIONAL_EMAIL_PROVIDER` | `none` (default), `smtp`, `resend`. Anything else → `none`. |
| `BOS_TRANSACTIONAL_EMAIL_FROM` | required; must contain a plausible email |
| Resend | needs `RESEND_API_KEY` |
| SMTP | needs `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD`; port 587 default |

`transactionalEmailConfigured()` is false unless provider + from + secrets are complete.

Cloud Run `deploy/cloudrun/service.yaml`:

```
BOS_TRANSACTIONAL_EMAIL_PROVIDER=none
```

`deploy/env.production.example` same. Verify script: **PASS** “transactional email fail-closed until secrets exist”.

Missing configuration **fails closed**: `sendTransactionalEmail` returns `{ ok: false, error: 'MAIL_UNAVAILABLE', provider: 'none' }` and does not throw into a booking transaction.

Invalid recipient → `MAIL_INVALID` and the fetch/SMTP path is not called.

Provider reject → `MAIL_REJECTED`.

`GET /api/mail/status` returns `{ configured, provider }` with `Cache-Control: no-store` and never echoes keys.

---

## 2. Templates

`buildTransactionalEmail(template, fields)`:

| Id | Subject | Body rules |
|---|---|---|
| `booking_confirmation` | `Booking confirmed: {reference}` | amount optional; “This message is not a tax invoice.” |
| `refund_notice` | `Refund update for {reference}` | money movement depends on verified payment + provider |
| `account_closure` | `BookOurSpace account closed` | sessions revoked; financial records retained |

No HTML injection of untrusted markup beyond caller-supplied strings (plain text).

---

## 3. Delivery integration

`sendTransactionalEmail` is imported only by `tests/transactional-email.test.mjs`. Checkout, enroll, PG pay, venue book, and account closure **do not call it**.

That is fail-closed for customers (no accidental mail through a half-configured SMTP) and unfinished for product (no confirmation email in production).

Do not wire send into money RPCs until:

- provider secrets live in Secret Manager
- `BOS_TRANSACTIONAL_EMAIL_FROM` is a domain the provider can send
- send failures cannot roll back a committed booking (mail after commit, log `MAIL_*`)

---

## 4. Local tests

`npx tsx --test tests/transactional-email.test.mjs` (this session):

- fail-closed with provider `none`
- Resend without API key → `MAIL_UNAVAILABLE`
- Resend mock POST to `https://api.resend.com/emails` with Bearer header, no key logged
- SMTP without host credentials → `MAIL_UNAVAILABLE`
- invalid recipient → `MAIL_INVALID`, delivery function not invoked
- booking/refund template copy
- `/api/mail/status` hides credentials

**7/7 pass.**

---

## 5. Remaining blockers

1. No booking/refund/closure call site.
2. Production SMTP/Resend secrets absent (intentional).
3. Historical continuation note that only `GUEST_EMAIL_MISMATCH` existed is now superseded for the **module**, not for checkout wiring.
