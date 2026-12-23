import { redirect } from "next/navigation";
import { ClanClient } from "@/components/ClanClient";
import { createClient } from "@/lib/supabase/server";
import type { Clan, Invite, Membership, Message } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: memberships } = await supabase
    .from("memberships")
    .select("id, clan_id, user_id, role, joined_at")
    .eq("user_id", user.id)
    .order("joined_at", { ascending: true })
    .limit(1)
    .returns<Membership[]>();

  const membership = memberships?.[0];

  if (!membership) {
    redirect("/onboarding");
  }

  const [{ data: clan }, { data: members }, { data: invites }, { data: messages }] = await Promise.all([
    supabase.from("clans").select("id, name, context, created_at, created_by").eq("id", membership.clan_id).single<Clan>(),
    supabase
      .from("memberships")
      .select("id, clan_id, user_id, role, joined_at")
      .eq("clan_id", membership.clan_id)
      .order("joined_at", { ascending: true })
      .returns<Membership[]>(),
    supabase
      .from("invites")
      .select("id, clan_id, email, invited_by, created_at")
      .eq("clan_id", membership.clan_id)
      .order("created_at", { ascending: false })
      .returns<Invite[]>(),
    supabase
      .from("messages")
      .select("id, clan_id, sender_id, content, media_url, media_type, duration, file_size, created_at, deleted_at")
      .eq("clan_id", membership.clan_id)
      .order("created_at", { ascending: true })
      .limit(100)
      .returns<Message[]>()
  ]);

  const signedMessages = await Promise.all(
    (messages ?? []).map(async (message) => {
      if (!message.media_url) {
        return message;
      }

      const { data } = await supabase.storage.from("clan-media").createSignedUrl(message.media_url, 60 * 60);
      return { ...message, signed_url: data?.signedUrl ?? null };
    })
  );

  if (!clan) {
    redirect("/onboarding");
  }

  return (
    <ClanClient
      userId={user.id}
      clan={clan}
      membership={membership}
      members={members ?? []}
      invites={invites ?? []}
      initialMessages={signedMessages}
    />
  );
}
