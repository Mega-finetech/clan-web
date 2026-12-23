# CLAN

Private, closed-loop, mobile-first messaging built with Next.js App Router, Tailwind CSS v4, and Supabase.

## Setup

1. Create a Supabase project.
2. Run `supabase/schema.sql` in the Supabase SQL editor before using the app.
3. Copy `.env.example` to `.env.local` and fill in:

```bash
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
```

4. Install and run:

```bash
npm install
npm run dev
```

## Guardrails

- Clan membership is capped at 50 in the UI, Server Actions, RLS insert policy, and a database trigger.
- A user can belong to only one Clan through `memberships_one_clan_per_user`.
- All public Supabase tables have RLS enabled.
- Mutations go through Next.js Server Actions and return `{ success: boolean, error?: string }`.
- Messages are soft-deleted by setting `deleted_at`; the app does not hard-delete messages.
- Destructive UI actions use `window.confirm()` and pending submit states disable buttons with spinners.
