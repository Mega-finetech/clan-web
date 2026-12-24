import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus } from "lucide-react";
import { getClans, getMe, getPendingInvites } from "@/lib/api/clans";
import { InviteCard } from "@/components/onboarding/OnboardingFlow";
import { SignOutButton } from "@/components/SignOutButton";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const [user, clans, pendingInvites] = await Promise.all([getMe(), getClans(), getPendingInvites()]);

  if (clans.length === 0 && pendingInvites.length === 0) {
    redirect("/onboarding");
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col px-5 py-10">
      <header className="mb-8 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.24em] text-accent">Private loop</p>
          <h1 className="font-headline text-6xl font-bold uppercase leading-none text-primary">CLAN</h1>
          <p className="mt-3 truncate text-sm text-foreground/62">{user.email}</p>
        </div>
        <SignOutButton />
      </header>

      {pendingInvites.length > 0 ? (
        <section className="mb-5 grid gap-3 rounded-clan border border-border bg-card p-4">
          <h2 className="font-headline text-2xl font-bold uppercase text-primary">Pending invites</h2>
          {pendingInvites.map((invite) => (
            <InviteCard key={invite.id} invite={invite} />
          ))}
        </section>
      ) : null}

      <section className="grid gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-headline text-2xl font-bold uppercase text-primary">Your Clans</h2>
          <Link
            href="/onboarding"
            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-clan bg-accent px-4 text-sm font-bold text-background transition hover:bg-primary focus:outline-none focus:ring-2 focus:ring-ring/60"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Create Clan
          </Link>
        </div>

        {clans.map((clan) => (
          <Link
            key={clan.id}
            href={`/clans/${clan.id}`}
            className="flex items-center justify-between gap-3 rounded-clan border border-border bg-card p-4 transition hover:border-accent focus:outline-none focus:ring-2 focus:ring-ring/60"
          >
            <div className="min-w-0">
              <p className="truncate font-headline text-2xl font-bold uppercase text-primary">{clan.name}</p>
              <p className="mt-1 text-sm text-foreground/62">
                {clan.context} &middot; {clan.memberCount} / 50 members
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center rounded-clan border border-accent/30 bg-accent/10 px-2.5 py-1 text-xs font-bold uppercase tracking-[0.12em] text-accent">
              {clan.role}
            </span>
          </Link>
        ))}
      </section>
    </main>
  );
}
