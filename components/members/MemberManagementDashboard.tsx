"use client";

import { useEffect, useRef, useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { clsx } from "clsx";
import { Crown, Loader2, LogOut, Mail, UserMinus, UserPlus, Users, X } from "lucide-react";
import {
  inviteMemberAction,
  leaveClanAction,
  promoteToAdminAction,
  removeMemberAction,
  revokeInviteAction
} from "@/app/actions";
import type { ActionState, Clan, Invite, Membership } from "@/lib/types";

const emptyState: ActionState = { success: false };

type Props = {
  clan: Clan;
  currentUserId: string;
  currentUserRole: "admin" | "member";
  members: Membership[];
  invites: Invite[];
};

export function MemberManagementDashboard({ clan, currentUserId, currentUserRole, members, invites }: Props) {
  const memberCount = members.length;
  const isFull = memberCount >= 50;
  const nearingCap = memberCount >= 40 && !isFull;
  const isAdmin = currentUserRole === "admin";

  return (
    <section className="grid gap-4 rounded-clan border border-border bg-card p-4">
      {/* Capacity bar */}
      <div className="grid gap-2">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-accent" aria-hidden="true" />
            <h2 className="font-headline text-2xl font-bold uppercase text-primary">Members</h2>
          </div>
          <span
            className={clsx(
              "text-sm font-bold tabular-nums",
              isFull && "text-danger",
              nearingCap && !isFull && "text-accent",
              !nearingCap && !isFull && "text-foreground/62"
            )}
          >
            {memberCount} / 50
          </span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-background">
          <div
            className={clsx(
              "h-full rounded-full transition-all duration-300",
              isFull && "bg-danger",
              nearingCap && !isFull && "bg-accent",
              !nearingCap && !isFull && "bg-primary/30"
            )}
            style={{ width: `${Math.min((memberCount / 50) * 100, 100)}%` }}
          />
        </div>
        {isFull ? <p className="text-sm text-danger">This Clan is full.</p> : null}
      </div>

      {/* Invite form — admin only */}
      {isAdmin ? <InviteForm clanId={clan.id} disabled={isFull} /> : null}

      {/* Active members list */}
      <ActiveMembersList
        clanId={clan.id}
        currentUserId={currentUserId}
        isAdmin={isAdmin}
        members={members}
      />

      {/* Pending invites — admin only */}
      {isAdmin && invites.length > 0 ? (
        <PendingInvitesList clanId={clan.id} invites={invites} />
      ) : null}

      {/* Leave */}
      <LeaveSection
        clanId={clan.id}
        isAdmin={isAdmin}
        memberCount={memberCount}
      />
    </section>
  );
}

function InviteForm({ clanId, disabled }: { clanId: string; disabled: boolean }) {
  const [state, formAction] = useFormState(inviteMemberAction, emptyState);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.success) {
      formRef.current?.reset();
    }
  }, [state.success]);

  return (
    <form ref={formRef} action={formAction} className="grid gap-3">
      <input type="hidden" name="clanId" value={clanId} />
      <label className="grid gap-2 text-sm text-primary" htmlFor="invite-email">
        <span className="font-bold">Invite member</span>
        <div className="flex gap-2">
          <input
            id="invite-email"
            name="email"
            type="email"
            required
            disabled={disabled}
            className="min-h-11 flex-1 rounded-clan border border-border bg-input px-3 text-base text-foreground outline-none focus:border-accent"
            placeholder="person@example.com"
          />
          <InviteSendButton disabled={disabled} />
        </div>
      </label>
      {state.error ? <p className="text-sm text-danger">{state.error}</p> : null}
      {state.success ? <p className="text-sm text-accent">Invite sent.</p> : null}
    </form>
  );
}

function InviteSendButton({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={disabled || pending}
      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-clan bg-accent text-background transition hover:bg-primary focus:outline-none focus:ring-2 focus:ring-ring/60 disabled:opacity-50"
      aria-label="Send invite"
    >
      {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <UserPlus className="h-4 w-4" aria-hidden="true" />}
    </button>
  );
}

function ActiveMembersList({
  clanId,
  currentUserId,
  isAdmin,
  members
}: {
  clanId: string;
  currentUserId: string;
  isAdmin: boolean;
  members: Membership[];
}) {
  return (
    <div className="grid gap-2">
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-foreground/62">Active members</p>
      <div className="grid gap-2">
        {members.map((member) => {
          const isCurrentUser = member.user_id === currentUserId;
          return (
            <div
              key={member.id}
              className="flex items-center justify-between gap-3 rounded-clan border border-border bg-background p-3"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sm font-bold text-primary">
                    {isCurrentUser ? "You" : member.user_id.slice(0, 8)}
                  </p>
                  {member.role === "admin" ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-clan border border-accent/30 bg-accent/10 px-2 py-0.5 text-[11px] font-bold uppercase tracking-[0.12em] text-accent">
                      <Crown className="h-3 w-3" aria-hidden="true" />
                      Admin
                    </span>
                  ) : (
                    <span className="inline-flex items-center rounded-clan border border-border bg-card px-2 py-0.5 text-[11px] font-bold uppercase tracking-[0.12em] text-foreground/62">
                      Member
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-foreground/58">
                  Joined{" "}
                  {new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(member.joined_at))}
                </p>
              </div>

              {isAdmin && !isCurrentUser && member.role !== "admin" ? (
                <div className="flex shrink-0 gap-1">
                  <PromoteMemberForm memberId={member.id} clanId={clanId} />
                  <RemoveMemberForm memberId={member.id} clanId={clanId} />
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function PromoteMemberForm({ memberId, clanId }: { memberId: string; clanId: string }) {
  const [state, formAction] = useFormState(promoteToAdminAction, emptyState);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.success) {
      formRef.current?.reset();
    }
  }, [state.success]);

  return (
    <form
      ref={formRef}
      action={formAction}
      onSubmit={(event) => {
        if (!window.confirm("Promote this member to admin? They will gain full management access.")) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="memberId" value={memberId} />
      <input type="hidden" name="clanId" value={clanId} />
      <PromoteButton />
      {state.error ? <p className="mt-1 text-xs text-danger">{state.error}</p> : null}
    </form>
  );
}

function PromoteButton() {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex h-8 w-8 items-center justify-center rounded-clan text-accent transition hover:bg-accent/10 focus:outline-none focus:ring-2 focus:ring-accent/40"
      aria-label="Promote to admin"
      title="Promote to admin"
    >
      {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Crown className="h-3.5 w-3.5" aria-hidden="true" />}
    </button>
  );
}

function RemoveMemberForm({ memberId, clanId }: { memberId: string; clanId: string }) {
  const [state, formAction] = useFormState(removeMemberAction, emptyState);

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        if (!window.confirm("Remove this member from the Clan? They will need a new invite to rejoin.")) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="memberId" value={memberId} />
      <input type="hidden" name="clanId" value={clanId} />
      <RemoveButton />
      {state.error ? <p className="mt-1 text-xs text-danger">{state.error}</p> : null}
    </form>
  );
}

function RemoveButton() {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex h-8 w-8 items-center justify-center rounded-clan text-danger transition hover:bg-danger/10 focus:outline-none focus:ring-2 focus:ring-danger/40"
      aria-label="Remove member"
      title="Remove member"
    >
      {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />}
    </button>
  );
}

function PendingInvitesList({ clanId, invites }: { clanId: string; invites: Invite[] }) {
  return (
    <div className="grid gap-2">
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-foreground/62">
        Pending invites ({invites.length})
      </p>
      <div className="grid gap-2">
        {invites.map((invite) => (
          <div
            key={invite.id}
            className="flex items-center justify-between gap-3 rounded-clan border border-border bg-background p-3"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-primary">
                <Mail className="mr-1.5 inline h-3.5 w-3.5 align-text-bottom text-foreground/58" aria-hidden="true" />
                {invite.email}
              </p>
              <p className="mt-0.5 text-xs text-foreground/58">
                Invited{" "}
                {new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(invite.created_at))}
              </p>
            </div>
            <RevokeInviteForm inviteId={invite.id} clanId={clanId} />
          </div>
        ))}
      </div>
    </div>
  );
}

function RevokeInviteForm({ inviteId, clanId }: { inviteId: string; clanId: string }) {
  const [state, formAction] = useFormState(revokeInviteAction, emptyState);

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        if (!window.confirm("Revoke this invite? The person will no longer be able to join.")) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="inviteId" value={inviteId} />
      <input type="hidden" name="clanId" value={clanId} />
      <RevokeButton />
      {state.error ? <p className="mt-1 text-xs text-danger">{state.error}</p> : null}
    </form>
  );
}

function RevokeButton() {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex h-8 w-8 items-center justify-center rounded-clan text-danger transition hover:bg-danger/10 focus:outline-none focus:ring-2 focus:ring-danger/40"
      aria-label="Revoke invite"
      title="Revoke invite"
    >
      {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <X className="h-3.5 w-3.5" aria-hidden="true" />}
    </button>
  );
}

function LeaveSection({ clanId, isAdmin, memberCount }: { clanId: string; isAdmin: boolean; memberCount: number }) {
  const [state, formAction] = useFormState(leaveClanAction, emptyState);

  useEffect(() => {
    if (state.success) {
      window.location.href = "/onboarding";
    }
  }, [state.success]);

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        const message =
          memberCount === 1
            ? "You are the only member. Leaving will delete this Clan permanently. Continue?"
            : isAdmin
              ? "You are an admin. Before leaving, make sure another admin has been promoted. Continue?"
              : "Leave this Clan? You will need a new invite to rejoin.";

        if (!window.confirm(message)) {
          event.preventDefault();
        }
      }}
      className="border-t border-border pt-3"
    >
      <input type="hidden" name="clanId" value={clanId} />
      <LeaveButton isAdmin={isAdmin} memberCount={memberCount} />
      {state.success ? (
        <p className="mt-2 text-sm text-accent">Redirecting...</p>
      ) : null}
      {state.error ? <p className="mt-2 text-sm text-danger">{state.error}</p> : null}
    </form>
  );
}

function LeaveButton({ isAdmin, memberCount }: { isAdmin: boolean; memberCount: number }) {
  const { pending } = useFormStatus();

  const label =
    memberCount === 1 && isAdmin
      ? "Delete Clan"
      : "Leave Clan";

  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex w-full items-center justify-center gap-2 rounded-clan border border-danger/30 bg-danger/5 px-4 py-2.5 text-sm font-bold text-danger transition hover:bg-danger/10 focus:outline-none focus:ring-2 focus:ring-danger/40 disabled:opacity-50"
    >
      {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <LogOut className="h-4 w-4" aria-hidden="true" />}
      {label}
    </button>
  );
}
