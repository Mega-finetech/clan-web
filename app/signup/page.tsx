import { AuthForm } from "@/components/AuthForm";

export default function SignupPage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-5 py-10">
      <div className="mb-8">
        <p className="mb-3 text-xs font-bold uppercase tracking-[0.24em] text-accent">Private loop</p>
        <h1 className="font-headline text-6xl font-bold uppercase leading-none text-primary">CLAN</h1>
        <p className="mt-4 text-base leading-7 text-foreground/62">
          One closed space for the people who should already be in the room.
        </p>
      </div>

      <section className="rounded-clan border border-border bg-card p-5 shadow-2xl shadow-black/20">
        <AuthForm initialMode="register" />
      </section>
    </main>
  );
}
