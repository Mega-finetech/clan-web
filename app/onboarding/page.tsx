import { redirect } from "next/navigation";
import { getPendingInvitesAction } from "@/app/actions";
import { OnboardingFlow } from "@/components/onboarding/OnboardingFlow";
import { createClient } from "@/lib/supabase/server";
import type { Clan, Invite } from "@/lib/types";

export const dynamic = "force-dynamic";

type PendingInvite = Invite & {
  clan?: Pick<Clan, "id" | "name" | "context"> | null;
};

export default async function OnboardingPage() {
  const supabase = await createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: memberships } = await supabase
    .from("memberships")
    .select("id")
    .eq("user_id", user.id)
    .limit(1);

  if (memberships && memberships.length > 0) {
    redirect("/dashboard");
  }

  const pendingInvites = await getPendingInvitesAction();

  return (
    <OnboardingFlow
      userEmail={user.email ?? ""}
      pendingInvites={(pendingInvites.invites ?? []) as PendingInvite[]}
    />
  );
}
