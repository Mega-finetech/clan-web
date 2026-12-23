import Link from "next/link";
import { ImagePlus, LockKeyhole, MessageCircle } from "lucide-react";

const features = [
  {
    title: "Privacy",
    description: "Closed-loop spaces, invite-only access, and a room built around the people already trusted.",
    icon: LockKeyhole
  },
  {
    title: "Rich Messaging",
    description: "Keep the thread alive with fast text, voice, images, and moments that belong to the group.",
    icon: MessageCircle
  },
  {
    title: "Media Gallery",
    description: "Photos, clips, and shared memories stay organized inside the Clan they came from.",
    icon: ImagePlus
  }
];

function ClanLogo() {
  return (
    <svg className="h-9 w-9 text-accent" viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <path d="M24 4L42 14.5V33.5L24 44L6 33.5V14.5L24 4Z" stroke="currentColor" strokeWidth="3" />
      <path d="M16 18.5L24 14L32 18.5V29.5L24 34L16 29.5V18.5Z" fill="currentColor" opacity="0.22" />
      <path d="M16 18.5L24 23L32 18.5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M24 23V34" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

export default function LandingPage() {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
        <Link href="/" className="flex items-center gap-3" aria-label="Clan home">
          <ClanLogo />
          <span className="font-headline text-3xl font-bold uppercase leading-none text-primary">Clan</span>
        </Link>
        <Link
          href="/login"
          className="inline-flex min-h-11 items-center justify-center rounded-clan border border-border px-4 text-sm font-bold text-primary transition hover:border-accent hover:text-accent focus:outline-none focus:ring-2 focus:ring-ring/60"
        >
          Sign In
        </Link>
      </header>

      <section className="mx-auto grid min-h-[calc(100vh-5.25rem)] w-full max-w-6xl content-center gap-12 px-5 pb-12 pt-8 sm:px-8 lg:grid-cols-[1.04fr_0.96fr] lg:items-center">
        <div className="max-w-3xl">
          <p className="mb-4 text-xs font-bold uppercase tracking-[0.24em] text-accent">Private group messaging</p>
          <h1 className="font-headline text-6xl font-bold uppercase leading-[0.9] text-primary sm:text-7xl lg:text-8xl">
            Your private digital living room
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-8 text-foreground/74">
            Clan gives families, friends, offices, and school groups one quiet room for daily conversation, shared media,
            and the small context that makes a group feel like itself.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/login"
              className="inline-flex min-h-12 items-center justify-center rounded-clan bg-accent px-6 text-sm font-bold text-background transition hover:bg-primary focus:outline-none focus:ring-2 focus:ring-ring/70"
            >
              Sign In
            </Link>
            <Link
              href="/onboarding"
              className="inline-flex min-h-12 items-center justify-center rounded-clan border border-border bg-card px-6 text-sm font-bold text-primary transition hover:border-accent hover:text-accent focus:outline-none focus:ring-2 focus:ring-ring/60"
            >
              Create Clan
            </Link>
          </div>
        </div>

        <div className="relative min-h-96 overflow-hidden rounded-clan border border-border bg-card p-5">
          <div className="absolute inset-x-0 top-0 h-24 bg-accent/10" />
          <div className="relative grid h-full content-between gap-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-headline text-3xl font-bold uppercase text-primary">Family Room</p>
                <p className="text-sm text-foreground/62">12 members inside</p>
              </div>
              <ClanLogo />
            </div>
            <div className="grid gap-3">
              <div className="max-w-[82%] rounded-clan border border-border bg-background px-4 py-3">
                <p className="text-sm leading-6 text-foreground/78">Dinner moved to 7. Photos from today are in the gallery.</p>
              </div>
              <div className="ml-auto max-w-[78%] rounded-clan bg-accent px-4 py-3 text-background">
                <p className="text-sm font-bold leading-6">Perfect. I’ll bring dessert.</p>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="aspect-square rounded-clan border border-border bg-primary/10" />
                <div className="aspect-square rounded-clan border border-border bg-accent/20" />
                <div className="aspect-square rounded-clan border border-border bg-background" />
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto grid w-full max-w-6xl gap-4 px-5 pb-16 sm:px-8 md:grid-cols-3">
        {features.map((feature) => {
          const Icon = feature.icon;
          return (
            <article key={feature.title} className="rounded-clan border border-border bg-card p-5">
              <Icon className="mb-5 h-6 w-6 text-accent" aria-hidden="true" />
              <h2 className="font-headline text-3xl font-bold uppercase text-primary">{feature.title}</h2>
              <p className="mt-3 text-sm leading-6 text-foreground/70">{feature.description}</p>
            </article>
          );
        })}
      </section>

      <footer className="border-t border-border px-5 py-6 sm:px-8">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 text-sm text-foreground/58 sm:flex-row sm:items-center sm:justify-between">
          <p>Copyright {new Date().getFullYear()} Clan. All rights reserved.</p>
          <span className="inline-flex w-fit items-center rounded-clan border border-border bg-card px-3 py-2 text-xs font-bold uppercase tracking-[0.16em] text-accent">
            Engineered by Mega-Fintech
          </span>
        </div>
      </footer>
    </main>
  );
}
