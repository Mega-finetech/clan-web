"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useFormState, useFormStatus } from "react-dom";
import { BookOpen, Briefcase, Check, Heart, Home, Loader2, X } from "lucide-react";
import { acceptInviteAction, createClanAction, declineInviteAction } from "@/app/actions";
import type { ActionState, Clan, ClanContext, Invite } from "@/lib/types";

const initialState: ActionState = { success: false };

type PendingInvite = Invite & {
  clan?: Pick<Clan, "id" | "name" | "context"> | null;
};

type OnboardingFlowProps = {
  userEmail: string;
  pendingInvites: PendingInvite[];
};

const contexts: Array<{
  value: ClanContext;
  label: string;
  description: string;
  icon: typeof BookOpen;
}> = [
  { value: "School", label: "School", description: "Classes, clubs, study groups, and campus circles.", icon: BookOpen },
  { value: "Office", label: "Office", description: "Team rooms, project updates, and workday context.", icon: Briefcase },
  { value: "Family", label: "Family", description: "Home plans, check-ins, memories, and everyday care.", icon: Home },
  { value: "Friends", label: "Friends", description: "Group chat with more signal and less sprawl.", icon: Heart }
];

export function OnboardingFlow({ userEmail, pendingInvites }: OnboardingFlowProps) {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState("");
  const [context, setContext] = useState<ClanContext | "">("");
  const [state, formAction] = useFormState(createClanAction, initialState);
  const toast = useMemo(() => state.error, [state.error]);

  useEffect(() => {
    if (state.success) {
      router.push("/dashboard");
      router.refresh();
    }
  }, [router, state.success]);

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-lg flex-col justify-center px-5 py-10">
      <div className="mb-8">
        <p className="mb-3 text-xs font-bold uppercase tracking-[0.24em] text-accent">Onboarding</p>
        <h1 className="font-headline text-5xl font-bold uppercase leading-none text-primary">Create your Clan</h1>
        <p className="mt-4 break-words text-sm text-foreground/62">{userEmail}</p>
      </div>

      {pendingInvites.length > 0 ? (
        <section className="mb-5 grid gap-3 rounded-clan border border-border bg-card p-4">
          <h2 className="font-headline text-2xl font-bold uppercase text-primary">Pending invites</h2>
          {pendingInvites.map((invite) => (
            <InviteCard key={invite.id} invite={invite} />
          ))}
        </section>
      ) : null}

      <form action={formAction} className="rounded-clan border border-border bg-card p-5 shadow-2xl shadow-black/20">
        <input type="hidden" name="name" value={name} />
        <input type="hidden" name="context" value={context} />

        {step === 1 ? (
          <ClanNameForm
            value={name}
            onChange={setName}
            onContinue={() => {
              if (name.trim().length >= 2 && name.trim().length <= 50) {
                setStep(2);
              }
            }}
          />
        ) : (
          <ContextGrid selectedContext={context} onSelect={setContext} onBack={() => setStep(1)} />
        )}
      </form>

      {toast ? <Toast message={toast} /> : null}
    </main>
  );
}

function ClanNameForm({
  value,
  onChange,
  onContinue
}: {
  value: string;
  onChange: (value: string) => void;
  onContinue: () => void;
}) {
  const isValid = value.trim().length >= 2 && value.trim().length <= 50;

  return (
    <div className="grid gap-4">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent">Step 1</p>
        <h2 className="mt-2 font-headline text-3xl font-bold uppercase text-primary">Name the room</h2>
      </div>
      <label className="grid gap-2 text-sm text-primary" htmlFor="clan-name">
        Clan name
        <input
          id="clan-name"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          minLength={2}
          maxLength={50}
          required
          className="min-h-12 rounded-clan border border-border bg-input px-4 text-base text-foreground outline-none focus:border-accent focus:ring-2 focus:ring-ring/50"
          placeholder="The Inner Table"
        />
      </label>
      <button
        type="button"
        disabled={!isValid}
        onClick={onContinue}
        className="inline-flex min-h-11 items-center justify-center rounded-clan bg-accent px-4 text-sm font-bold text-background transition hover:bg-primary focus:outline-none focus:ring-2 focus:ring-ring/60"
      >
        Continue
      </button>
    </div>
  );
}

function ContextGrid({
  selectedContext,
  onSelect,
  onBack
}: {
  selectedContext: ClanContext | "";
  onSelect: (context: ClanContext) => void;
  onBack: () => void;
}) {
  return (
    <div className="grid gap-4">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent">Step 2</p>
        <h2 className="mt-2 font-headline text-3xl font-bold uppercase text-primary">Choose context</h2>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {contexts.map((context) => {
          const Icon = context.icon;
          const active = selectedContext === context.value;
          return (
            <button
              key={context.value}
              type="button"
              onClick={() => onSelect(context.value)}
              className={`grid min-h-36 gap-3 rounded-clan border p-4 text-left transition focus:outline-none focus:ring-2 focus:ring-ring/60 ${
                active ? "border-accent bg-accent text-background" : "border-border bg-background text-foreground hover:border-accent"
              }`}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span className="font-headline text-2xl font-bold uppercase leading-none">{context.label}</span>
              <span className={active ? "text-xs leading-5 text-background/72" : "text-xs leading-5 text-foreground/62"}>
                {context.description}
              </span>
            </button>
          );
        })}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-11 items-center justify-center rounded-clan border border-border bg-card px-4 text-sm font-bold text-primary transition hover:border-accent focus:outline-none focus:ring-2 focus:ring-ring/60"
        >
          Back
        </button>
        <CreateButton disabled={!selectedContext} />
      </div>
    </div>
  );
}

function CreateButton({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={disabled || pending}
      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-clan bg-accent px-4 text-sm font-bold text-background transition hover:bg-primary focus:outline-none focus:ring-2 focus:ring-ring/60"
    >
      {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Check className="h-4 w-4" aria-hidden="true" />}
      Create Clan
    </button>
  );
}

function InviteCard({ invite }: { invite: PendingInvite }) {
  return (
    <div className="grid gap-3 rounded-clan border border-border bg-background p-3">
      <div>
        <p className="font-bold text-primary">{invite.clan?.name ?? "Clan invite"}</p>
        {invite.clan?.context ? <p className="mt-1 text-sm text-foreground/62">{invite.clan.context}</p> : null}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <InviteAction action={acceptInviteAction} inviteId={invite.id} label="Accept" />
        <InviteAction action={declineInviteAction} inviteId={invite.id} label="Decline" secondary />
      </div>
    </div>
  );
}

function InviteAction({
  action,
  inviteId,
  label,
  secondary
}: {
  action: typeof acceptInviteAction;
  inviteId: string;
  label: string;
  secondary?: boolean;
}) {
  const [state, formAction] = useFormState(action, initialState);

  useEffect(() => {
    if (state.success) {
      window.location.href = label === "Accept" ? "/dashboard" : "/onboarding";
    }
  }, [label, state.success]);

  return (
    <form action={formAction}>
      <input type="hidden" name="inviteId" value={inviteId} />
      <InviteButton secondary={secondary}>{label}</InviteButton>
      {state.error ? <Toast message={state.error} /> : null}
    </form>
  );
}

function InviteButton({ children, secondary }: { children: React.ReactNode; secondary?: boolean }) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className={`inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-clan px-3 text-sm font-bold transition focus:outline-none focus:ring-2 focus:ring-ring/60 ${
        secondary ? "border border-border bg-card text-primary hover:border-accent" : "bg-accent text-background hover:bg-primary"
      }`}
    >
      {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : secondary ? <X className="h-4 w-4" aria-hidden="true" /> : <Check className="h-4 w-4" aria-hidden="true" />}
      {children}
    </button>
  );
}

function Toast({ message }: { message: string }) {
  return (
    <div className="fixed inset-x-4 bottom-4 z-50 mx-auto max-w-md rounded-clan border border-danger/40 bg-card px-4 py-3 text-sm text-foreground shadow-2xl shadow-black/40">
      {message}
    </div>
  );
}
