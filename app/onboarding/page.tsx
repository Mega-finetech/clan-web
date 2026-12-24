import { redirect } from "next/navigation";
import { getClans, getMe, getPendingInvites } from "@/lib/api/clans";
import { OnboardingFlow } from "@/components/onboarding/OnboardingFlow";

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const [user, clans, pendingInvites] = await Promise.all([getMe(), getClans(), getPendingInvites()]);

  if (clans.length > 0 || pendingInvites.length > 0) {
    redirect("/dashboard");
  }

  return <OnboardingFlow userEmail={user.email} pendingInvites={[]} />;
}
