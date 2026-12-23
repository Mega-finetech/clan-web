"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { ActionState, ClanContext, Invite, Message } from "@/lib/types";

const emptyState: ActionState = { success: false };
const clanContexts = ["School", "Office", "Family", "Friends"] as const;

function messageFromError(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }

  return "Something went wrong.";
}

function cleanText(value: FormDataEntryValue | null) {
  return typeof value === "string" ? value.trim() : "";
}

function cleanEmail(value: FormDataEntryValue | null) {
  return cleanText(value).toLowerCase();
}

function isClanContext(value: string): value is ClanContext {
  return clanContexts.includes(value as ClanContext);
}

async function getUser() {
  const supabase = await createClient();
  const {
    data: { user },
    error
  } = await supabase.auth.getUser();

  if (error || !user) {
    throw new Error("Authentication required.");
  }

  return { supabase, user };
}

async function getMembership(clanId: string, userId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("memberships")
    .select("id, clan_id, user_id, role")
    .eq("clan_id", clanId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return data;
}

export async function signInAction(_prevState: ActionState = emptyState, formData: FormData): Promise<ActionState> {
  const email = cleanEmail(formData.get("email"));
  const password = cleanText(formData.get("password"));

  if (!email || !password) {
    return { success: false, error: "Enter an email address and password." };
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true };
  } catch (error) {
    return { success: false, error: messageFromError(error) };
  }
}

export async function signUpAction(_prevState: ActionState = emptyState, formData: FormData): Promise<ActionState> {
  const email = cleanEmail(formData.get("email"));
  const password = cleanText(formData.get("password"));
  const confirmPassword = cleanText(formData.get("confirmPassword"));

  if (!email) {
    return { success: false, error: "Enter an email address." };
  }

  if (password.length < 6) {
    return { success: false, error: "Password must be at least 6 characters." };
  }

  if (password !== confirmPassword) {
    return { success: false, error: "Passwords do not match." };
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signUp({ email, password });

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true };
  } catch (error) {
    return { success: false, error: messageFromError(error) };
  }
}

export async function signOutAction(): Promise<ActionState> {
  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signOut();

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath("/", "layout");
    return { success: true };
  } catch (error) {
    return { success: false, error: messageFromError(error) };
  }
}

export async function createClanAction(_prevState: ActionState = emptyState, formData: FormData): Promise<ActionState> {
  const name = cleanText(formData.get("name"));
  const context = cleanText(formData.get("context"));

  if (name.length < 2 || name.length > 50) {
    return { success: false, error: "Clan name must be 2-50 characters." };
  }

  if (!isClanContext(context)) {
    return { success: false, error: "Choose a Clan context." };
  }

  try {
    const { supabase } = await getUser();
    const { error } = await supabase.rpc("create_clan_with_admin", {
      clan_name: name,
      clan_context: context
    });

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath("/dashboard");
    revalidatePath("/onboarding");
    return { success: true };
  } catch (error) {
    return { success: false, error: messageFromError(error) };
  }
}

export async function getPendingInvitesAction(): Promise<
  ActionState & {
    invites?: Array<Invite & { clan?: { id: string; name: string; context: ClanContext } | null }>;
  }
> {
  try {
    const { supabase, user } = await getUser();
    const email = user.email?.toLowerCase();

    if (!email) {
      return { success: false, error: "Your account has no email address.", invites: [] };
    }

    const { data, error } = await supabase
      .from("invites")
      .select("id, clan_id, email, invited_by, created_at, clan:clans(id, name, context)")
      .eq("email", email)
      .order("created_at", { ascending: false });

    if (error) {
      return { success: false, error: error.message, invites: [] };
    }

    return {
      success: true,
      invites: (data ?? []) as unknown as Array<Invite & { clan?: { id: string; name: string; context: ClanContext } | null }>
    };
  } catch (error) {
    return { success: false, error: messageFromError(error), invites: [] };
  }
}

export async function acceptInviteAction(_prevState: ActionState = emptyState, formData: FormData): Promise<ActionState> {
  const inviteId = cleanText(formData.get("inviteId"));

  if (!inviteId) {
    return { success: false, error: "Invite not found." };
  }

  try {
    const { supabase } = await getUser();
    const { error } = await supabase.rpc("accept_invite", {
      invite_id: inviteId
    });

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath("/dashboard");
    revalidatePath("/onboarding");
    return { success: true };
  } catch (error) {
    return { success: false, error: messageFromError(error) };
  }
}

export async function declineInviteAction(_prevState: ActionState = emptyState, formData: FormData): Promise<ActionState> {
  const inviteId = cleanText(formData.get("inviteId"));

  if (!inviteId) {
    return { success: false, error: "Invite not found." };
  }

  try {
    const { supabase } = await getUser();
    const { error } = await supabase.from("invites").delete().eq("id", inviteId);

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath("/onboarding");
    return { success: true };
  } catch (error) {
    return { success: false, error: messageFromError(error) };
  }
}

export async function inviteMemberAction(_prevState: ActionState = emptyState, formData: FormData): Promise<ActionState> {
  const clanId = cleanText(formData.get("clanId"));
  const email = cleanEmail(formData.get("email"));

  if (!clanId || !email) {
    return { success: false, error: "Clan and email are required." };
  }

  try {
    const { supabase, user } = await getUser();
    const membership = await getMembership(clanId, user.id);

    if (!membership || membership.role !== "admin") {
      return { success: false, error: "Only Clan admins can invite members." };
    }

    const { count, error: countError } = await supabase
      .from("memberships")
      .select("id", { count: "exact", head: true })
      .eq("clan_id", clanId);

    if (countError) {
      return { success: false, error: countError.message };
    }

    if ((count ?? 0) >= 50) {
      return { success: false, error: "Clan member limit reached." };
    }

    const { error } = await supabase.from("invites").insert({
      clan_id: clanId,
      email,
      invited_by: user.id
    });

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath("/dashboard");
    return { success: true };
  } catch (error) {
    return { success: false, error: messageFromError(error) };
  }
}

export async function sendMessageAction(_prevState: ActionState = emptyState, formData: FormData): Promise<ActionState> {
  const clanId = cleanText(formData.get("clanId"));
  const content = cleanText(formData.get("content"));
  const mediaFile = formData.get("media");

  if (!clanId) {
    return { success: false, error: "Clan not found." };
  }

  if (!content && (!(mediaFile instanceof File) || mediaFile.size === 0)) {
    return { success: false, error: "Write a message or attach media." };
  }

  try {
    const { supabase, user } = await getUser();
    const membership = await getMembership(clanId, user.id);

    if (!membership) {
      return { success: false, error: "You are not a member of this Clan." };
    }

    let mediaPath: string | null = null;
    let mediaType: string | null = null;
    let fileSize: number | null = null;

    if (mediaFile instanceof File && mediaFile.size > 0) {
      if (mediaFile.size > 10 * 1024 * 1024) {
        return { success: false, error: "Media must be 10MB or smaller." };
      }

      const kind = mediaFile.type.split("/")[0];
      if (!["image", "video", "audio"].includes(kind)) {
        return { success: false, error: "Only image, video, or audio files are supported." };
      }

      const safeName = mediaFile.name.toLowerCase().replace(/[^a-z0-9._-]/g, "-");
      mediaPath = `${clanId}/${user.id}/${Date.now()}-${safeName}`;
      mediaType = kind;
      fileSize = mediaFile.size;

      const { error: uploadError } = await supabase.storage.from("clan-media").upload(mediaPath, mediaFile, {
        contentType: mediaFile.type,
        upsert: false
      });

      if (uploadError) {
        return { success: false, error: uploadError.message };
      }
    }

    const { error } = await supabase.from("messages").insert({
      clan_id: clanId,
      sender_id: user.id,
      content: content || null,
      media_url: mediaPath,
      media_type: mediaType,
      file_size: fileSize
    });

    if (error) {
      if (mediaPath) {
        await supabase.storage.from("clan-media").remove([mediaPath]);
      }

      return { success: false, error: error.message };
    }

    revalidatePath("/dashboard");
    return { success: true };
  } catch (error) {
    return { success: false, error: messageFromError(error) };
  }
}

export async function revokeInviteAction(_prevState: ActionState = emptyState, formData: FormData): Promise<ActionState> {
  const inviteId = cleanText(formData.get("inviteId"));
  const clanId = cleanText(formData.get("clanId"));

  if (!inviteId || !clanId) {
    return { success: false, error: "Invite not found." };
  }

  try {
    const { supabase, user } = await getUser();
    const membership = await getMembership(clanId, user.id);

    if (!membership || membership.role !== "admin") {
      return { success: false, error: "Only Clan admins can revoke invites." };
    }

    const { error } = await supabase.from("invites").delete().eq("id", inviteId).eq("clan_id", clanId);

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath("/dashboard");
    return { success: true };
  } catch (error) {
    return { success: false, error: messageFromError(error) };
  }
}

export async function removeMemberAction(_prevState: ActionState = emptyState, formData: FormData): Promise<ActionState> {
  const memberId = cleanText(formData.get("memberId"));
  const clanId = cleanText(formData.get("clanId"));

  if (!memberId || !clanId) {
    return { success: false, error: "Member not found." };
  }

  try {
    const { supabase, user } = await getUser();
    const membership = await getMembership(clanId, user.id);

    if (!membership || membership.role !== "admin") {
      return { success: false, error: "Only Clan admins can remove members." };
    }

    const { data: target, error: targetError } = await supabase
      .from("memberships")
      .select("id, role")
      .eq("id", memberId)
      .eq("clan_id", clanId)
      .maybeSingle();

    if (targetError || !target) {
      return { success: false, error: "Member not found." };
    }

    if (target.role === "admin") {
      return { success: false, error: "Cannot remove another admin." };
    }

    const { error } = await supabase.from("memberships").delete().eq("id", memberId).eq("clan_id", clanId);

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath("/dashboard");
    return { success: true };
  } catch (error) {
    return { success: false, error: messageFromError(error) };
  }
}

export async function promoteToAdminAction(_prevState: ActionState = emptyState, formData: FormData): Promise<ActionState> {
  const memberId = cleanText(formData.get("memberId"));
  const clanId = cleanText(formData.get("clanId"));

  if (!memberId || !clanId) {
    return { success: false, error: "Member not found." };
  }

  try {
    const { supabase, user } = await getUser();
    const membership = await getMembership(clanId, user.id);

    if (!membership || membership.role !== "admin") {
      return { success: false, error: "Only Clan admins can promote members." };
    }

    const { data: target, error: targetError } = await supabase
      .from("memberships")
      .select("id, role")
      .eq("id", memberId)
      .eq("clan_id", clanId)
      .maybeSingle();

    if (targetError || !target) {
      return { success: false, error: "Member not found." };
    }

    if (target.role === "admin") {
      return { success: false, error: "This member is already an admin." };
    }

    const { error } = await supabase.from("memberships").update({ role: "admin" }).eq("id", memberId).eq("clan_id", clanId);

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath("/dashboard");
    return { success: true };
  } catch (error) {
    return { success: false, error: messageFromError(error) };
  }
}

export async function leaveClanAction(_prevState: ActionState = emptyState, formData: FormData): Promise<ActionState> {
  const clanId = cleanText(formData.get("clanId"));

  if (!clanId) {
    return { success: false, error: "Clan not found." };
  }

  try {
    const { supabase, user } = await getUser();
    const membership = await getMembership(clanId, user.id);

    if (!membership) {
      return { success: false, error: "You are not a member of this Clan." };
    }

    if (membership.role === "admin") {
      const { count, error: countError } = await supabase
        .from("memberships")
        .select("id", { count: "exact", head: true })
        .eq("clan_id", clanId);

      if (countError) {
        return { success: false, error: countError.message };
      }

      if ((count ?? 0) > 1) {
        const { count: adminCount } = await supabase
          .from("memberships")
          .select("id", { count: "exact", head: true })
          .eq("clan_id", clanId)
          .eq("role", "admin");

        if ((adminCount ?? 0) <= 1) {
          return { success: false, error: "Promote another admin before leaving." };
        }
      }
    }

    const { error } = await supabase.from("memberships").delete().eq("id", membership.id).eq("user_id", user.id);

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath("/dashboard");
    return { success: true };
  } catch (error) {
    return { success: false, error: messageFromError(error) };
  }
}

const PAGE_SIZE = 24;

export async function fetchImagesAction(
  clanId: string,
  cursor?: string
): Promise<ActionState & { images?: Message[]; nextCursor?: string | null }> {
  try {
    const { supabase, user } = await getUser();
    const membership = await getMembership(clanId, user.id);

    if (!membership) {
      return { success: false, error: "You are not a member of this Clan." };
    }

    let query = supabase
      .from("messages")
      .select("id, clan_id, sender_id, content, media_url, media_type, duration, file_size, created_at, deleted_at")
      .eq("clan_id", clanId)
      .eq("media_type", "image")
      .not("media_url", "is", null)
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(PAGE_SIZE + 1);

    if (cursor) {
      query = query.lt("created_at", cursor);
    }

    const { data, error } = await query;

    if (error) {
      return { success: false, error: error.message };
    }

    const hasMore = data.length > PAGE_SIZE;
    const images = hasMore ? data.slice(0, PAGE_SIZE) : (data ?? []);
    const nextCursor = hasMore ? images[images.length - 1]?.created_at ?? null : null;

    const signed = await Promise.all(
      images.map(async (message) => {
        const messageTyped = message as unknown as Message;
        if (!messageTyped.media_url) return messageTyped;
        const { data: signedData } = await supabase.storage.from("images").createSignedUrl(messageTyped.media_url, 60 * 60);
        return { ...messageTyped, signed_url: signedData?.signedUrl ?? null };
      })
    );

    return {
      success: true,
      images: signed,
      nextCursor
    };
  } catch (error) {
    return { success: false, error: messageFromError(error) };
  }
}

export async function softDeleteMessageAction(formData: FormData): Promise<ActionState> {
  const messageId = cleanText(formData.get("messageId"));
  const clanId = cleanText(formData.get("clanId"));

  if (!messageId || !clanId) {
    return { success: false, error: "Message not found." };
  }

  try {
    const { supabase, user } = await getUser();
    const membership = await getMembership(clanId, user.id);

    if (!membership) {
      return { success: false, error: "You are not a member of this Clan." };
    }

    const { error } = await supabase
      .from("messages")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", messageId)
      .eq("clan_id", clanId)
      .eq("sender_id", user.id);

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath("/dashboard");
    return { success: true };
  } catch (error) {
    return { success: false, error: messageFromError(error) };
  }
}
