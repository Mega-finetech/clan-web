import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { ApiError } from "@/lib/api/server";
import { getClanDetails, getClanMessages, getClans, getMe } from "@/lib/api/clans";
import { ClanClient } from "@/components/ClanClient";
import { SignOutButton } from "@/components/SignOutButton";
import type { Clan, Membership } from "@/lib/types";

export const dynamic = "force-dynamic";

type Params = { params: { clanId: string } };

export default async function ClanPage({ params }: Params) {
  const [user, clans] = await Promise.all([getMe(), getClans()]);
  const summary = clans.find((c) => c.id === params.clanId);

  if (!summary) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col justify-center px-5 py-10">
        <section className="rounded-clan border border-danger/40 bg-card p-5">
          <p className="text-xs font-bold uppercase tracking-[0.24em] text-danger">403 Forbidden</p>
          <h1 className="mt-2 font-headline text-4xl font-bold uppercase text-primary">Not a member</h1>
          <p className="mt-3 text-sm leading-6 text-foreground/70">
            You are not a member of this Clan. Ask an admin for an invite.
          </p>
          <Link
            href="/dashboard"
            className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-clan bg-accent px-4 text-sm font-bold text-background"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            Back to Clans
          </Link>
        </section>
      </main>
    );
  }

  let details;
  let initialMessages: Awaited<ReturnType<typeof getClanMessages>>["messages"] = [];
  try {
    [details, { messages: initialMessages }] = await Promise.all([
      getClanDetails(params.clanId, summary.role === "admin"),
      getClanMessages(params.clanId, { limit: 100 }),
    ]);
  } catch (error) {
    if (error instanceof ApiError && error.status === 403) {
      return (
        <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col justify-center px-5 py-10">
          <section className="rounded-clan border border-danger/40 bg-card p-5">
            <p className="text-xs font-bold uppercase tracking-[0.24em] text-danger">403 Forbidden</p>
            <h1 className="mt-2 font-headline text-4xl font-bold uppercase text-primary">Not a member</h1>
            <Link href="/dashboard" className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-clan bg-accent px-4 text-sm font-bold text-background">
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              Back to Clans
            </Link>
          </section>
        </main>
      );
    }
    throw error;
  }

  const clan: Clan = {
    id: summary.id,
    name: summary.name,
    context: summary.context,
    created_at: "",
    created_by: ""
  };

  const membership: Membership = details.members.find((m) => m.user_id === user.id) ?? {
    id: "",
    clan_id: summary.id,
    user_id: user.id,
    role: summary.role,
    joined_at: "",
  };

  return (
    <ClanClient
      userId={user.id}
      clan={clan}
      membership={membership}
      members={details.members}
      invites={details.invites}
      initialMessages={initialMessages}
    />
  );
}
