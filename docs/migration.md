# Clan: Supabase to self-built backend migration specification

Version 1.0 · 2026-12-19 · Owner: adelanisamuel2k21@gmail.com

## Overriding decisions (highest authority)

1. Backend folder is `clanbackend` (earlier drafts: `clan-api`). Frontend folder is `clan-web`. `CLAN` is frozen legacy, never edited.
2. One person can belong to many Clans (like WhatsApp groups): create as many as liked, be invited into as many others; each Clan still holds at most 50 members.
   - `memberships` unique on `(clan_id, user_id)`, index on `user_id`. Never unique on `user_id` alone.
   - Creating a Clan is always allowed for a verified user; no `ALREADY_IN_CLAN` check.
   - Accepting an invite returns 409 `ALREADY_IN_CLAN` only when already a member of that same Clan; 409 `CLAN_FULL` at 50.
   - `requireMember(req, clanId)` looks up membership for that user and that Clan, so a user may be admin in one Clan and member in another.
   - `GET /api/clans` lists every Clan the user belongs to (`id, name, context, role, member count`). Any single-current-Clan lookup (including me-style routes) uses this list plus the `clanId` in the URL.
   - `GET /ws` subscribes the socket to every Clan the user belongs to. Hub adds a subscription on create/join, removes it on leave/removal.
   - Frontend: after sign-in the dashboard lists the user's Clans with a button to create another; `/onboarding` only for a user with no Clans and no pending invites; `/clans/[clanId]` loads that Clan, 403 for non-members.
   - Leaving or being removed from one Clan never affects other Clans.

Playbook decision: where an endpoint name differs between playbook and this spec, this spec wins.

## Goals and scope

- Remove every `@supabase/*` package and Supabase env var from shipped code.
- Keep UI, routes, copy and component interfaces unchanged (subject to the multi-Clan amendment).
- Re-create RLS, the 50-member trigger, private storage and realtime delivery in our own server.
- One-machine development, no external service.
- No Supabase data migration; everyone registers again.

## Architecture

| Component | Responsibility | Talks to |
|---|---|---|
| `clan-web` (Next.js 14, port 3000) | Pages, thin Server Actions, `/api/*` rewrite | `clanbackend` over HTTP |
| `clanbackend` (Fastify 5, port 4000) | Auth, authorization, validation, business rules, uploads, WS fan-out | PostgreSQL, storage |
| PostgreSQL (5432) | State, constraints, member-cap trigger | `clanbackend` only |
| Storage driver | Private image and voice bytes | `clanbackend` only |

Browser reaches `clanbackend` through Next.js for pages/API calls and opens the WebSocket directly to `NEXT_PUBLIC_WS_URL`.

Backend layout:
```
clanbackend/
  migrations/    0001_init.sql, ...
  scripts/       migrate.ts
  src/
    server.ts    buildApp() + listen
    config.ts    zod-validated env
    db.ts        pg Pool, query(), withTx()
    plugins/     session, guards, rate limit, cors, multipart, websocket
    routes/      auth.ts, clans.ts, invites.ts, members.ts, messages.ts, media.ts, ws.ts
    services/    clanService, inviteService, messageService
    realtime/hub.ts
    storage/     driver.ts, local.ts, sniff.ts
    schemas/     zod request/response schemas
  tests/
  storage/       uploaded files, git-ignored
```
Routes parse input and shape responses; services hold rules and SQL; nothing outside `db.ts` imports `pg`.

Stack: Node 22 LTS, TypeScript strict, CommonJS build, Fastify 5, `pg` with hand-written SQL, `zod`, argon2id, native WebSockets (`@fastify/websocket`, `ws`), httpOnly session cookie. No JWT, no ORM.

## Database (`migrations/0001_init.sql`)

8 objects: `users`, `sessions`, `email_tokens`, `clans`, `memberships`, `invites`, `messages`, `schema_migrations`. `citext` extension for email columns.

```sql
CREATE EXTENSION IF NOT EXISTS citext;

CREATE TABLE users (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email             citext NOT NULL UNIQUE,
  password_hash     text NOT NULL,
  display_name      text NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 50),
  email_verified_at timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash   bytea NOT NULL UNIQUE,
  created_at   timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  expires_at   timestamptz NOT NULL,
  user_agent   text
);
CREATE INDEX sessions_user_id_idx ON sessions (user_id);

CREATE TABLE email_tokens (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose    text NOT NULL CHECK (purpose IN ('verify_email', 'reset_password')),
  token_hash bytea NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  used_at    timestamptz
);

CREATE TABLE clans (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 50),
  context    text NOT NULL CHECK (context IN ('School', 'Office', 'Family', 'Friends')),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE memberships (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clan_id   uuid NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
  user_id   uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE (clan_id, user_id),
  role      text NOT NULL CHECK (role IN ('admin', 'member')),
  joined_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX memberships_clan_id_idx ON memberships (clan_id);
CREATE INDEX memberships_user_id_idx ON memberships (user_id);

CREATE TABLE invites (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clan_id    uuid NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
  email      citext NOT NULL,
  invited_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (clan_id, email)
);
CREATE INDEX invites_email_idx ON invites (email);

CREATE TABLE messages (
  id         uuid PRIMARY KEY,
  clan_id    uuid NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
  sender_id  uuid NOT NULL REFERENCES users(id),
  content    text CHECK (content IS NULL OR char_length(content) <= 2000),
  media_url  text,
  media_type text CHECK (media_type IN ('voice_note', 'image')),
  media_name text,
  duration   integer CHECK (duration IS NULL OR duration BETWEEN 0 AND 300),
  file_size  integer CHECK (file_size IS NULL OR file_size > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT content_or_media CHECK (deleted_at IS NOT NULL OR content IS NOT NULL OR media_url IS NOT NULL),
  CONSTRAINT media_pair CHECK ((media_url IS NULL) = (media_type IS NULL)),
  CONSTRAINT voice_has_duration CHECK (media_type IS DISTINCT FROM 'voice_note' OR duration IS NOT NULL),
  CONSTRAINT image_size_cap CHECK (media_type IS DISTINCT FROM 'image' OR (file_size IS NOT NULL AND file_size <= 5242880))
);
CREATE INDEX messages_feed_idx ON messages (clan_id, created_at DESC, id DESC);
CREATE INDEX messages_gallery_idx ON messages (clan_id, media_type, created_at DESC, id DESC) WHERE deleted_at IS NULL;

CREATE OR REPLACE FUNCTION enforce_member_limit() RETURNS trigger AS $$
BEGIN
  PERFORM 1 FROM clans WHERE id = NEW.clan_id FOR UPDATE;
  IF (SELECT count(*) FROM memberships WHERE clan_id = NEW.clan_id) >= 50 THEN
    RAISE EXCEPTION 'clan_full';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER memberships_member_limit
BEFORE INSERT ON memberships
FOR EACH ROW EXECUTE FUNCTION enforce_member_limit();
```

`scripts/migrate.ts` applies `.sql` files in name order inside a transaction, recording each in `schema_migrations` (name primary key, applied_at).

## Response shaping

- API returns camelCase JSON matching REQ-3 to REQ-7 interfaces.
- `mediaUrl` is always `/api/clans/{clanId}/messages/{id}/media` (or absolute on `MEDIA_BASE_URL`); storage key never leaves the server.
- Deleted message: `content`, `mediaUrl`, `duration`, `fileSize` null; `mediaType` kept; `deletedAt` set.
- Every message carries `senderName`.
- Error shape: `{ "error": { "code": "...", "message": "...", "fields": { ... } } }`. Validation = 422.

## Authentication and sessions

- `POST /api/auth/signup`: `{ email, password (8-128), displayName (1-50) }` → 201 `{ user }` + cookie. argon2id (memoryCost 19456, timeCost 2, parallelism 1). Duplicate email → 409.
- `POST /api/auth/login`: `{ email, password }` → 200 `{ user, membership }` + cookie. Verify against a fixed dummy hash for unknown email. Any failure → 401 "Invalid email or password."
- `POST /api/auth/logout`: delete session row, clear cookie → 204.
- `GET /api/auth/me`: `{ user: { id, email, displayName, emailVerified }, membership: {...} | null }` (me-style single membership superseded by `GET /api/clans` for multi-Clan screens).
- `POST /api/auth/verify-email`, `POST /api/auth/resend-verification` → 204.
- Cookie `clan_session`: 32 random bytes base64url, HttpOnly, SameSite=Lax, Secure in production, Path `/`, Max-Age 30 days, `COOKIE_DOMAIN` optional. Only SHA-256 hash stored in `sessions.token_hash`. Refresh `last_seen_at`/`expires_at` when older than 24 h.
- Unverified users can sign in and create a Clan but see no pending invites and cannot accept any. Single-use `email_tokens` valid 24 h. `AUTO_VERIFY_EMAIL=true` development only; server refuses to boot with it in production.
- Rate limit signup/login: 10 per 15 min per IP, 5 per 15 min per email → 429. Never log auth request bodies.
- Frontend routing: no cookie → `/dashboard`, `/onboarding` redirect to `/login`; cookie on `/login` → `/dashboard`; invalid session → Server Component gets 401, clears cookie, redirects `/login`; signed in with no Clans and no pending invites → `/onboarding`. Middleware checks cookie presence only.

## Authorization

- `requireUser` → 401 `UNAUTHENTICATED`.
- `requireMember(req, clanId)` → 403 `FORBIDDEN` when no membership for that user in that Clan.
- `requireAdmin(clanId)` = requireMember + `role = 'admin'`.
- Services take `clanId` from the guard result, never the body. Register all Clan routes inside one plugin whose `preHandler` runs the guard.
- Rule matrix highlights: create Clan (verified, name 2-50 trimmed, valid context, insert clan + admin membership in one tx); invite (admin, valid email, not member, no pending invite, <50); revoke invite (admin of that Clan); pending invites & accept require verified email; accept locks invite then clan then inserts membership, deletes invite on `CLAN_FULL` and commits before returning 409; duplicate membership `23505` → `ALREADY_IN_CLAN`; promote/remove target must be in same Clan; cannot remove admin (`CANNOT_REMOVE_ADMIN`); leave: non-admin leaves, admin leaves only if another admin exists (`SOLE_ADMIN`), sole member leaves and Clan is deleted (also `storage.deletePrefix` after commit); messages read member, send with client UUID (idempotent same sender, 409 if another sender owns id), delete sender still member (repeat succeeds); WebSocket valid session with membership, close 4401/4403.
- Map trigger `'clan_full'` → 409 `CLAN_FULL`. 403 for resource in another Clan, 404 for missing resource in own Clan.

## API contract (all under `/api`, cookie auth)

Auth: `POST /auth/signup`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/verify-email`, `POST /auth/resend-verification`.

Clans/invites/members:
- `GET /clans` — every Clan the user belongs to (`id, name, context, role, member count`)
- `POST /clans` `{ name, context }` → 201 `{ clanId }`
- `GET /invites/pending` (verified) → 200 `{ invites: [{ id, clanName, invitedByEmail }] }`
- `POST /invites/:inviteId/accept` (verified) → 200 `{ clanId }`
- `POST /invites/:inviteId/decline` → 204
- `GET /clans/:clanId/members` (member) → `{ members: [{ id, userId, name, email, role, joinedAt }], capacity: { count, max: 50 } }` (`id` is membership id)
- `GET /clans/:clanId/invites` (admin) → `{ invites: [{ id, email, createdAt }] }`
- `POST /clans/:clanId/invites` (admin) `{ email }` → 201 `{ invite }`
- `DELETE /clans/:clanId/invites/:inviteId` (admin) → 204
- `POST /clans/:clanId/members/:membershipId/promote` (admin) → 204
- `DELETE /clans/:clanId/members/:membershipId` (admin) → 204
- `POST /clans/:clanId/leave` (member) → 200 `{ clanDeleted: boolean }`

Messages and media:
- `GET /clans/:clanId/messages` — `limit` (default/max 100), `beforeId`, `afterId`, returns `{ messages, hasMore }` oldest first. No cursor = newest page. Resolve cursor id to `(created_at, id)` in SQL; fetch limit+1 then reverse.
- `POST /clans/:clanId/messages` `{ id, content }` → 201 full Message plus `created_at`.
- `DELETE /clans/:clanId/messages/:messageId` → 200 `{ success: true }`.
- `POST /clans/:clanId/images` multipart `id`, `file` → 201 `{ url, size, message }`.
- `POST /clans/:clanId/voice-notes` multipart `id`, `duration`, `file` → 201 `{ url, duration, message }`.
- `GET /clans/:clanId/messages/:messageId/media` — Range, `?download=1`, 200/206/416.
- `GET /clans/:clanId/media` — `limit` (default 24, max 50), `cursor` → `{ images: [{ id, mediaUrl, createdAt, senderName, fileSize }], nextCursor, totalCount }`.
- `GET /health` → 200 `{ status: "ok", ok: true }` (SELECT 1; playbook Step 0 accepts `{ ok: true }`).

Message object: `{ id, clanId, senderId, senderName, content, mediaUrl, mediaType, duration, fileSize, createdAt, deletedAt }`.

## Realtime over WebSockets

- `GET /ws`: check `Origin` against `FRONTEND_ORIGIN`, authenticate cookie (4401), require membership (4403), subscribe socket to **all** Clans the user belongs to, send `{ type: 'ready', clanId }` (multi-Clan: one ready per Clan or ready with clanIds per amendment). Ping every 25 s; terminate on missed pong.
- Events: `message.created { message }` after commit (sender receives its own echo), `message.deleted { message }` with content/media stripped, `mediaType` kept. Publish after commit; publish failure never fails request.
- Hub: in-memory `clanId -> Set<Conn>`; `join`, `publish`, `disconnectUser(userId, code = 4403)`. Add subscription when user creates/joins a Clan; remove on leave/removal; close user's sockets with 4403 on leave/removal.
- Client `lib/realtime/socket.ts`: `subscribe(type, handler) => unsubscribe`; opens on first subscriber, closes on last; backoff 1-30 s with jitter, reset after `ready`, reconnect immediately on `online`; no reconnect on 4401/4403; on reconnect catch up via `GET /messages?afterId=<last known id>` and merge by id (gallery reloads first page + count).
- Single API process only (v1); scaling path is PostgreSQL LISTEN/NOTIFY or Redis pub/sub.

## File storage

- `StorageDriver` interface: `put`, `stat`, `createReadStream`, `delete`, `deletePrefix`. `LocalDiskDriver` rooted at `STORAGE_DIR` (default `./storage`), keys `{clanId}/{messageId}.{ext}`, reject `..` or leading `/`. `STORAGE_DRIVER` chooses future `S3Driver`.
- Max sizes: images 5,242,880 bytes; voice notes 10 MB, duration 0-300 s.
- Signatures: JPEG `FF D8 FF`, PNG `89 50 4E 47`, GIF `GIF87a`/`GIF89a`, WebP `RIFF....WEBP`, HEIC `ftyp` brand heic/heix/mif1 → jpg/png/gif/webp/heic. Voice: MP4/M4A `ftyp` at byte 4, WebM `1A 45 DF A3`, Ogg `OggS` → m4a/webm/ogg. Never trust client MIME or extension.
- Pipeline: check membership → multipart stream with limits → sniff signature → write `STORAGE_DIR/tmp` → move to final key → insert message row with `media_url` = key, `media_name` = sanitized filename ≤120 chars, `file_size` = bytes written → delete file if insert fails → publish `message.created` after commit.
- Serving: `Content-Type` from extension, `X-Content-Type-Options: nosniff`, `Cache-Control: private, max-age=86400`, Range `bytes=start-end` → 206 with `Content-Range`, `Accept-Ranges: bytes`, correct `Content-Length`; invalid range → 416; `?download=1` → `Content-Disposition: attachment; filename="..."` using `media_name`. `MEDIA_BASE_URL` bypasses rewrite if needed.
- Soft delete removes file immediately; Clan deletion calls `deletePrefix(clanId)` after commit; hourly tmp cleanup (files older than 1 hour); back up `pg_dump` + `STORAGE_DIR` together.

## Frontend re-routing

- `lib/api/server.ts` `apiFetch` forwards cookie via `cookies().toString()`, `API_ORIGIN`, `cache: 'no-store'`, throws `ApiError`.
- `lib/api/client.ts` `apiFetch` relative `/api/...`, `credentials: 'include'`, plus `uploadWithProgress` via XMLHttpRequest.
- `lib/realtime/socket.ts` as above.
- `lib/env.ts`: `getApiEnv()` returns `{ apiOrigin, wsUrl }`, `wsUrl` falls back to `wss://<current host>/ws` (same-origin proxy) or current host `/ws`.
- `next.config.mjs`: rewrite `/api/:path*` → `${process.env.API_ORIGIN}/api/:path*` (keep existing `serverActions.bodySizeLimit`).
- `clan-web/.env.local`: `API_ORIGIN=http://localhost:4000`, `NEXT_PUBLIC_WS_URL=ws://localhost:4000/ws`.
- `app/actions.ts`: keep every exported name, parameter list and return type; each body calls `apiFetch`; on `ApiError` return `{ success: false, error: e.message }`; keep `revalidatePath`.
- Keep `app/page.tsx`, `app/layout.tsx`, `app/globals.css` (design), `public/`, presentational components, `hooks/useAudioRecorder.ts` untouched apart from Step 0 fixes and required data wiring.

## Environment variables

Backend `clanbackend/.env`: `DATABASE_URL`, optional `DATABASE_URL_TEST`, `PORT=4000`, `NODE_ENV=development`, `FRONTEND_ORIGIN=http://localhost:3000` (comma-separated allowed), `STORAGE_DIR=./storage`, `STORAGE_DRIVER=local`, optional `COOKIE_DOMAIN`, `AUTO_VERIFY_EMAIL=true` (dev only), `EMAIL_DRIVER=console` (or `resend`), optional `RESEND_API_KEY`, optional `MEDIA_BASE_URL`. No `SESSION_SECRET`.

Frontend `clan-web/.env.local`: `API_ORIGIN=http://localhost:4000`, optional `NEXT_PUBLIC_WS_URL=ws://localhost:4000/ws`. No Supabase vars.

## Phases and gates (playbook Steps 0-8)

0. Scaffold both projects — `/health` ok, landing page renders, both build, first git commit.
1. Database — 8 tables + `memberships_member_limit` trigger; 50 members ok, 51st raises `clan_full`; idempotent migrate.
2. Auth — sign up, stay signed in after refresh, logout, HttpOnly cookie, wrong password 401; tests cover register/login/logout/cookie flags.
3. Clans/invites/members — REQ-2/3 criteria, multi-Clan, `GET /api/clans`, 60 parallel accepts end at exactly 50, invite consumed on full.
4. Messages/realtime — two browsers live, restart catch-up, tombstone on delete, WS close 4401/4403, paging and deletion tests.
5. Voice/images — signature/size checks, Range 206/416, `?download=1`, `uploadWithProgress`, phone HTTPS recording/seeking.
6. Gallery — cursor paging, `totalCount`, live prepend/removal, download, infinite scroll.
7. Hardening & Supabase removal — verification command prints nothing, helmet, structured pino redaction, email sender interface, cleanup job, graceful shutdown, security checklist.
8. Deployment — Caddy one-origin `:8080` + `cloudflared tunnel --url http://localhost:8080`, phone HTTPS smoke test, deployment note (VPS, PostgreSQL, Caddy TLS, nightly pg_dump, R2/S3, real mailer).

## Security checklist

argon2id and no password logs; 32-byte tokens stored hashed; HttpOnly/SameSite Lax/Secure in prod cookie; CORS + WS Origin restricted to `FRONTEND_ORIGIN`; every Clan route guarded with per-route cross-Clan 403 test; parameterized SQL only; signature-checked size-limited uploads in private storage; signup/login rate limits; verified email for pending invites and acceptance; `AUTO_VERIFY_EMAIL` off in prod and refuses boot; helmet registered; `.env` git-ignored and npm audit clean; Supabase project paused/deleted and shared keys rotated after Step 7.
