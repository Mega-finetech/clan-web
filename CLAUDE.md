# Clan standing rules

- Product: Clan, a private invite-only group chat, max 50 members per Clan. One person can create and belong to many Clans.
- Read docs/migration.md and docs/spec.md before changing anything. If code and docs disagree, stop and ask.
- Backend: Node 22, TypeScript strict, Fastify 5, zod, pg (plain SQL migrations, no ORM), argon2. No JWT, no Supabase.
- Frontend: Next.js 14 App Router, Tailwind v4. Keep the existing design and Server Action names and return shapes {success, error?}.
- Never print, log or commit secrets. .env and .env.local stay out of git; keep .env.example current.
- Authorization is checked on the server in every Clan route (requireUser, requireMember, requireAdmin).
- One step at a time. Do only what the step lists. Do not refactor unrelated files.
- After each step run: npm run build, npm test, and the step's manual check. Report results honestly, including failures.
- Windows PowerShell: use Remove-Item -Recurse -Force, -LiteralPath for [clanId] paths, curl.exe not curl.
- Never delete the legacy CLAN folder. Ask before deleting any file.
