# Database architecture (Phase 3)

PostgreSQL on **Neon** (serverless), accessed through **Drizzle ORM** +
`@neondatabase/serverless` (HTTP driver — no TCP pool needed, ideal for
Vercel functions).

## Layout

```
src/
  db/
    schema.ts            # Drizzle pgTable definitions
    index.ts             # Lazy getDb() client (null when DATABASE_URL unset)
    migrations/          # drizzle-kit generated SQL + journal
  lib/
    db/queries.ts        # Typed, session-scoped data access
    security/
      session.ts         # Anonymous token → HttpOnly cookie → SHA-256 hash
      csrf.ts            # Same-origin guard for mutations
  app/api/
    history/route.ts         # GET list · DELETE all
    history/[id]/route.ts    # GET one · DELETE one
    predict/route.ts         # validates → ML service → persists result
```

## Schema — `assessment_history`

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid PK | `gen_random_uuid()` |
| session_id_hash | text | SHA-256 of session token — never the raw token |
| predicted_class | int | 0 absence / 1 presence |
| probability | double | P(presence), 0–1 |
| risk_category | text | "low" / "high" |
| model_name | text | e.g. "CardioAI" |
| model_version | text | e.g. "1.0.0" |
| created_at | timestamptz | default now(), indexed |

Indexes: `session_id_hash`, `created_at`.

**Privacy:** raw health measurements are never stored — only the model
outcome and provenance. No names, emails, or contact data exist anywhere
in the schema.

## Anonymous sessions

1. First request needing identity calls `ensureSession()`.
2. A 256-bit `crypto.randomBytes` token is set as an **HttpOnly** cookie
   (`cardioai_sid`, `SameSite=Lax`, `Secure` in production, 1-year maxAge,
   path `/`).
3. Only `SHA-256(token)` is stored/queried — DB leaks expose no usable
   identifiers; client JS can never read the token.
4. Every query is scoped by the hash → cross-session access is impossible
   by construction (a record simply won't match the WHERE clause).

**Limitations:** per-browser identity — clearing cookies, private-mode
endings or switching devices loses history. No account recovery exists.
This is an intentional privacy trade-off for an anonymous academic app.

## Migrations

```bash
npx drizzle-kit generate   # regenerate SQL after schema changes
npx drizzle-kit migrate    # apply migrations (needs DATABASE_URL)
npx drizzle-kit push       # dev shortcut: sync schema directly
```

## Idempotent persistence

`insertAssessment` checks for an identical record (same session +
probability + model version) created in the last 2 minutes and returns it
instead of inserting — protecting against double-submits and retries.

## Failure behavior

- `DATABASE_URL` unset → queries throw `DbUnavailableError` → API returns
  `503 db_not_configured`; UI shows an honest unavailable state.
- Prediction persistence failure → API still returns the real prediction
  with `persisted: false`; nothing is fabricated.
