# SecureAuth API

> A hardened authentication and access-control backend built with Node.js, Express and PostgreSQL. Short-lived JWT access tokens, rotating refresh tokens with reuse detection, ownership-based authorization, and an attack-driven test suite that proves each defense works.

[![CI](https://github.com/YOUR-USERNAME/secureauth-api/actions/workflows/ci.yml/badge.svg)](https://github.com/YOUR-USERNAME/secureauth-api/actions)
![Node](https://img.shields.io/badge/node-20+-339933?logo=node.js&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)

---

## Overview

Most tutorial APIs implement login and stop there. Real systems get attacked: passwords are guessed, tokens are stolen, and users change an id in a URL to read someone else's data.

**SecureAuth API** is a small backend that treats those attacks as the main design requirement. It has no frontend. Its purpose is to show, with working code and automated tests, how an API should handle accounts, sessions and permissions securely.

It was built to demonstrate:

- how to design **authentication** that limits the damage of a stolen token,
- how to enforce **authorization** (roles and ownership) so users only reach their own data,
- how to **validate input** and query the database safely,
- how to **detect and log** suspicious activity, and
- how to **prove** each defense with tests that run in CI.

## Security Highlights

| Threat | Defense in this project | Proof |
|---|---|---|
| Stolen database | Passwords hashed with **argon2id**; refresh tokens stored only as **SHA-256 hashes** | `auth.test.js` |
| Password guessing | Per-IP **rate limiting** plus temporary **account lockout**; identical error for unknown email and wrong password | `rateLimit.test.js`, `auth.test.js` |
| Stolen access token | **15-minute** JWT lifetime, algorithm pinned to HS256 on verify | `auth.test.js` |
| Stolen refresh token | **Rotation** on every use plus **reuse detection** that revokes the whole session family | `refreshRotation.test.js` |
| Reading another user's data (IDOR/BOLA) | **Ownership check** on every note query | `authorization.test.js` |
| Normal user calling admin routes | **requireRole** middleware, deny by default | `authorization.test.js` |
| Privilege escalation via request body | **Zod allow-list** schemas reject unknown fields such as `role` | `injection.test.js` |
| SQL injection | **Parameterized queries** only, no string-built SQL | `injection.test.js` |
| Browser-based attacks | **Helmet** headers, strict **CORS** allow-list, `httpOnly` + `secure` + `sameSite=strict` refresh cookie | `app.test.js` |
| Oversized requests | Request body size limit | `injection.test.js` |
| No visibility after an incident | **Audit log** table and structured **pino** logs with secrets redacted | `auth.test.js` |
| Vulnerable dependencies and leaked secrets | **npm audit**, **CodeQL**, **Dependabot** and **gitleaks** in CI | GitHub Actions |

## Architecture

Every request passes through the same ordered pipeline. Any layer can stop it and return an error.

```mermaid
flowchart TD
    C[Client] --> S[Security middleware<br/>Helmet, CORS, rate limit, size cap]
    S --> V[Input validation<br/>Zod, reject unknown fields]
    V --> A[Authentication<br/>verify access JWT]
    A --> Z[Authorization<br/>role and ownership checks]
    Z --> SV[Controllers and services]
    SV --> DB[(PostgreSQL)]
    S -.429.-> E[Error handler]
    V -.422.-> E
    A -.401.-> E
    Z -.403.-> E
    A -.security events.-> AU[Audit log + pino]
    Z -.security events.-> AU
    SV -.security events.-> AU
```

### Token lifecycle

```mermaid
sequenceDiagram
    participant C as Client
    participant A as API
    participant D as PostgreSQL
    C->>A: POST /auth/login (email, password)
    A->>D: Find user, verify argon2 hash
    A-->>C: Access JWT (15 min) + refresh cookie (httpOnly)
    C->>A: GET /notes (Bearer access token)
    A-->>C: 200, only the caller's notes
    Note over C,A: Access token expires
    C->>A: POST /auth/refresh (cookie)
    A->>D: BEGIN, lock token row by hash
    alt Token not used before
        A->>D: Mark used, insert new token in same family, COMMIT
        A-->>C: New access JWT + new refresh cookie
    else Token already used (possible theft)
        A->>D: Revoke whole family, write audit log, COMMIT
        A-->>C: 401, login required
    end
```

**Why this design**

- **Two tokens.** A stolen access token is only useful for minutes. The long-lived refresh token never travels with normal requests.
- **Opaque refresh tokens.** A random 64-byte value with no meaning, looked up by its hash. Easy to revoke and reveals nothing if leaked. SHA-256 is enough because the value cannot be guessed, unlike a human-chosen password.
- **Rotation with reuse detection.** Each refresh token works once. If an old one reappears, it was copied, so the whole session family is revoked.
- **Atomic rotation.** The check and rotation run inside one database transaction with a row lock (`SELECT ... FOR UPDATE`), so two simultaneous refreshes can never both succeed. A token replayed within a short grace window (10 seconds by default) is treated as a harmless race between two tabs and rejected without revoking the session. A token replayed after that window is treated as theft and the whole family is revoked.

## Tech Stack

| Area | Tools |
|---|---|
| Runtime and framework | Node.js 20, Express |
| Database | PostgreSQL 16, `pg` (plain parameterized SQL) |
| Authentication | `argon2`, `jsonwebtoken`, Node `crypto` |
| Validation | `zod` |
| Hardening | `helmet`, `cors`, `express-rate-limit`, `cookie-parser` |
| Logging | `pino` |
| Testing | `jest`, `supertest` |
| CI and supply chain | GitHub Actions, CodeQL, `npm audit`, Dependabot, gitleaks |

## API Reference

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/health` | Public | Liveness check |
| POST | `/auth/register` | Public | Create an account |
| POST | `/auth/login` | Public, rate limited | Returns access token, sets refresh cookie |
| POST | `/auth/refresh` | Refresh cookie | Rotate refresh token, issue new access token |
| POST | `/auth/logout` | Refresh cookie | Revoke session, clear cookie |
| GET | `/users/me` | Authenticated | Current user's profile |
| GET | `/notes` | Authenticated | List the caller's notes |
| POST | `/notes` | Authenticated | Create a note |
| GET | `/notes/:id` | Owner only | Read one note |
| PATCH | `/notes/:id` | Owner only | Update a note |
| DELETE | `/notes/:id` | Owner only | Delete a note |
| GET | `/admin/users` | Admin only | List users |
| GET | `/admin/audit-logs` | Admin only | Review security events |

**Status codes used:** `200`, `201`, `204`, `401` (not authenticated), `403` (not allowed), `404`, `409` (duplicate email), `422` (validation failed), `429` (rate limited).

## Database Schema

| Table | Key columns | Notes |
|---|---|---|
| `users` | `id`, `email` (unique), `password_hash`, `role`, `failed_attempts`, `locked_until` | Role is `user` or `admin` |
| `refresh_tokens` | `id`, `user_id`, `token_hash` (indexed), `family_id`, `expires_at`, `used_at`, `revoked_at` | One row per issued token |
| `notes` | `id`, `owner_id`, `content` | The resource used to demonstrate ownership checks |
| `audit_logs` | `id`, `user_id`, `event`, `ip`, `created_at` | Failed logins, lockouts, denials, token reuse |

Constraints and indexes: unique email, foreign keys with cascading deletes, indexes on `users.email`, `refresh_tokens.token_hash` and `notes.owner_id`.

## OWASP API Security Top 10 (2023) Coverage

| Risk | Covered by |
|---|---|
| API1 Broken Object Level Authorization | Ownership checks on all note queries |
| API2 Broken Authentication | Argon2id, short-lived JWTs, rotating refresh tokens, lockout, rate limits |
| API3 Broken Object Property Level Authorization | Zod allow-lists, response field filtering |
| API4 Unrestricted Resource Consumption | Rate limiting, body size limit |
| API5 Broken Function Level Authorization | `requireRole` on admin routes |
| API6 Unrestricted Access to Sensitive Business Flows | Rate limits on register and login |
| API7 Server Side Request Forgery | Not applicable, the API never fetches user-supplied URLs |
| API8 Security Misconfiguration | Helmet, strict CORS, safe error handler, validated environment config |
| API9 Improper Inventory Management | Single documented API version, endpoint table above |
| API10 Unsafe Consumption of APIs | All inputs validated, no third-party API calls |

## Testing

The test suite is written as attacks. Test names state what the attacker tries:

- rejects a wrong password with the same message as an unknown email
- locks the account after repeated failed logins
- returns `429` after too many login attempts
- rejects a tampered or expired access token
- rejects a JWT signed with `alg: none`
- revokes the whole session when a refresh token is reused
- handles two simultaneous refresh requests without issuing two valid tokens
- blocks user A from reading, editing or deleting user B's note
- blocks a normal user from admin routes
- ignores a `role: admin` field in the registration body
- does not return data for a SQL injection payload in login and note fields

Run them with `npm test`. The same suite runs on every push in GitHub Actions together with `npm audit`, CodeQL analysis and gitleaks secret scanning.

## Project Structure

```
secureauth-api/
├── .github/
│   ├── workflows/ci.yml        # tests, npm audit, CodeQL, gitleaks
│   └── dependabot.yml
├── migrations/
│   └── 001_init.sql            # tables, constraints, indexes
├── scripts/
│   └── migrate.js              # runs SQL migrations
├── src/
│   ├── config/                 # validated env settings, database pool
│   ├── middlewares/            # authenticate, requireRole, validate, rate limiters, error handler
│   ├── modules/
│   │   ├── auth/               # register, login, refresh, logout
│   │   ├── users/
│   │   ├── notes/              # ownership-protected resource
│   │   └── admin/              # admin-only routes
│   ├── utils/                  # AppError, asyncHandler, hashing, tokens, audit, logger
│   ├── app.js                  # builds the Express app (no listen, so tests can import it)
│   └── server.js               # starts the server
├── tests/
│   ├── helpers/                # test database setup, factories
│   └── *.test.js               # auth, rotation, authorization, injection, rate limit
├── .env.example
├── jest.config.js
└── package.json
```

Each feature lives in its own module (routes, controller, service, schemas) so the layers stay small and testable.

## Getting Started

**Prerequisites:** Node.js 20+, PostgreSQL 16+.

```bash
git clone https://github.com/YOUR-USERNAME/secureauth-api.git
cd secureauth-api
npm install
cp .env.example .env     # then fill in the values
npm run migrate
npm run dev
```

**Environment variables** (the app validates these at startup and refuses to run if any are missing or weak):

| Variable | Purpose |
|---|---|
| `PORT` | Server port |
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_SECRET` | Long random secret for signing access tokens (at least 32 characters) |
| `CORS_ORIGIN` | Allowed frontend origin |
| `NODE_ENV` | `development`, `test` or `production` |

**Create an admin user** (needed for the `/admin/*` routes), PowerShell:

```powershell
$env:ADMIN_EMAIL="admin@example.com"; $env:ADMIN_PASSWORD="a-long-password-here"; npm run create-admin
```

All settings, including token lifetimes, lockout and rate-limit values, are listed in `.env.example`.

**Try it:**

```bash
curl -X POST http://localhost:3000/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"demo@example.com","password":"CorrectHorse123!"}'
```

## Design Decisions and Trade-offs

- **Plain SQL over an ORM.** Makes parameterized queries and transactions explicit, which is the point of the project.
- **Access token in the Authorization header, refresh token in a cookie.** Keeps the powerful long-lived token out of JavaScript's reach, and `sameSite=strict` limits CSRF exposure on the refresh endpoint.
- **15-minute window accepted.** A JWT cannot be revoked before it expires, so a stolen access token stays usable for up to 15 minutes. Short life plus revocable refresh tokens is the chosen trade-off.
- **Lockout kept short.** Account lockout can be abused to lock real users out, so lock times are brief and paired with rate limiting.

## Known Limitations and Roadmap

- Rate limiting is in-memory, which suits a single instance. Running several instances would need a shared store such as Redis.
- No email verification or password reset flow yet.
- Optional next step: TOTP two-factor authentication.
- Not independently penetration tested. The OWASP table above describes intended coverage, backed by the included tests.

## What I Learned

- Designing token lifecycles, and why rotation and reuse detection matter.
- Authorization failures (IDOR, mass assignment) are more common than authentication failures, and they are easy to miss without negative tests.
- Writing tests that attack the system, not just confirm the happy path.
- Treating configuration, logging and dependencies as part of security.

## Author

**Aqsam Shahid** · Rawalpindi, Pakistan
[GitHub](https://github.com/YOUR-USERNAME) · [LinkedIn](https://linkedin.com/in/YOUR-USERNAME) · aforaqsam@gmail.com
