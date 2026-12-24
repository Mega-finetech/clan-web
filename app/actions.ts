"use server";

import { revalidatePath } from "next/cache";
import { apiFetch, ApiError } from "@/lib/api/server";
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

function revalidateClanPaths(clanId?: string) {
  revalidatePath("/dashboard");
  revalidatePath("/onboarding");
  if (clanId) revalidatePath(`/clans/${clanId}`);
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
    await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email, password }
    });

    revalidatePath("/", "layout");
    return { success: true };
  } catch (error) {
    if (error instanceof ApiError) {
      return { success: false, error: error.message };
    }
    return { success: false, error: messageFromError(error) };
  }
}

export async function signUpAction(_prevState: ActionState = emptyState, formData: FormData): Promise<ActionState> {
  const email = cleanEmail(formData.get("email"));
  const password = cleanText(formData.get("password"));
  const confirmPassword = cleanText(formData.get("confirmPassword"));
  const displayName = cleanText(formData.get("displayName"));

  if (!email) {
    return { success: false, error: "Enter an email address." };
  }

  if (displayName.length < 1 || displayName.length > 50) {
    return { success: false, error: "Display name must be 1-50 characters." };
  }

  if (password.length < 8) {
    return { success: false, error: "Password must be at least 8 characters." };
  }

  if (password !== confirmPassword) {
    return { success: false, error: "Passwords do not match." };
  }

  try {
    await apiFetch("/api/auth/signup", {
      method: "POST",
      body: { email, password, displayName }
    });

    revalidatePath("/", "layout");
    return { success: true };
  } catch (error) {
    if (error instanceof ApiError) {
      return { success: false, error: error.message };
    }
    return { success: false, error: messageFromError(error) };
  }
}

export async function signOutAction(): Promise<ActionState> {
  try {
    await apiFetch("/api/auth/logout", { method: "POST" });

    revalidatePath("/", "layout");
    return { success: true };
  } catch (error) {
    if (error instanceof ApiError) {
      return { success: false, error: error.message };
    }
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
    const { clanId } = await apiFetch<{ clanId: string }>("/api/clans", {
      method: "POST",
      body: { name, context }
    });
    revalidateClanPaths(clanId);
    return { success: true };
  } catch (error) {
    if (error instanceof ApiError) {
      return { success: false, error: error.message };
    }
    return { success: false, error: messageFromError(error) };
  }
}

export async function getPendingInvitesAction(): Promise<
  ActionState & {
    invites?: Array<Invite & { clan?: { id: string; name: string; context: ClanContext } | null }>;
  }
> {
  try {
    const data = await apiFetch<{ invites: Array<{ id: string; clanName: string; invitedByEmail: string }> }>(
      "/api/invites/pending"
    );
    return {
      success: true,
      invites: data.invites.map((invite) => ({
        id: invite.id,
        clan_id: "",
        email: invite.invitedByEmail,
        invited_by: "",
        created_at: "",
        clan: { id: "", name: invite.clanName, context: "Friends" }
      }))
    };
  } catch (error) {
    if (error instanceof ApiError) {
      return { success: false, error: error.message, invites: [] };
    }
    return { success: false, error: messageFromError(error), invites: [] };
  }
}

export async function acceptInviteAction(_prevState: ActionState = emptyState, formData: FormData): Promise<ActionState> {
  const inviteId = cleanText(formData.get("inviteId"));

  if (!inviteId) {
    return { success: false, error: "Invite not found." };
  }

  try {
    const { clanId } = await apiFetch<{ clanId: string }>(`/api/invites/${inviteId}/accept`, { method: "POST" });
    revalidateClanPaths(clanId);
    return { success: true };
  } catch (error) {
    if (error instanceof ApiError) {
      return { success: false, error: error.message };
    }
    return { success: false, error: messageFromError(error) };
  }
}

export async function declineInviteAction(_prevState: ActionState = emptyState, formData: FormData): Promise<ActionState> {
  const inviteId = cleanText(formData.get("inviteId"));

  if (!inviteId) {
    return { success: false, error: "Invite not found." };
  }

  try {
    await apiFetch(`/api/invites/${inviteId}/decline`, { method: "POST" });
    revalidateClanPaths();
    return { success: true };
  } catch (error) {
    if (error instanceof ApiError) {
      return { success: false, error: error.message };
    }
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
    await apiFetch(`/api/clans/${clanId}/invites`, {
      method: "POST",
      body: { email }
    });
    revalidateClanPaths(clanId);
    return { success: true };
  } catch (error) {
    if (error instanceof ApiError) {
      return { success: false, error: error.message };
    }
    return { success: false, error: messageFromError(error) };
  }
}

export async function sendMessageAction(_prevState: ActionState = emptyState, formData: FormData): Promise<ActionState> {
  const clanId = cleanText(formData.get("clanId"));
  const content = cleanText(formData.get("content"));
  const id = cleanText(formData.get("id")) || crypto.randomUUID();
  const mediaFile = formData.get("media");

  if (!clanId) {
    return { success: false, error: "Clan not found." };
  }

  // Text-only path (Step 4). Media uploads remain legacy until Step 5/6.
  const hasMedia = mediaFile instanceof File && mediaFile.size > 0;
  if (!hasMedia) {
    if (!content) {
      return { success: false, error: "Write a message or attach media." };
    }
    if (content.length > 2000) {
      return { success: false, error: "Message is too long." };
    }
    try {
      await apiFetch(`/api/clans/${clanId}/messages`, {
        method: "POST",
        body: { id, content }
      });
      return { success: true };
    } catch (error) {
      if (error instanceof ApiError) {
        return { success: false, error: error.message };
      }
      return { success: false, error: messageFromError(error) };
    }
  }

  // Legacy Supabase media path (to be migrated in Step 5/6).
  if (!content && !hasMedia) {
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
    await apiFetch(`/api/clans/${clanId}/invites/${inviteId}`, { method: "DELETE" });
    revalidateClanPaths(clanId);
    return { success: true };
  } catch (error) {
    if (error instanceof ApiError) {
      return { success: false, error: error.message };
    }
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
    await apiFetch(`/api/clans/${clanId}/members/${memberId}`, { method: "DELETE" });
    revalidateClanPaths(clanId);
    return { success: true };
  } catch (error) {
    if (error instanceof ApiError) {
      return { success: false, error: error.message };
    }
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
    await apiFetch(`/api/clans/${clanId}/members/${memberId}/promote`, { method: "POST" });
    revalidateClanPaths(clanId);
    return { success: true };
  } catch (error) {
    if (error instanceof ApiError) {
      return { success: false, error: error.message };
    }
    return { success: false, error: messageFromError(error) };
  }
}

export async function leaveClanAction(_prevState: ActionState = emptyState, formData: FormData): Promise<ActionState> {
  const clanId = cleanText(formData.get("clanId"));

  if (!clanId) {
    return { success: false, error: "Clan not found." };
  }

  try {
    await apiFetch(`/api/clans/${clanId}/leave`, { method: "POST" });
    revalidateClanPaths(clanId);
    return { success: true };
  } catch (error) {
    if (error instanceof ApiError) {
      return { success: false, error: error.message };
    }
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
    await apiFetch(`/api/clans/${clanId}/messages/${messageId}`, { method: "DELETE" });
    return { success: true };
  } catch (error) {
    if (error instanceof ApiError) {
      return { success: false, error: error.message };
    }
    return { success: false, error: messageFromError(error) };
  }
}
