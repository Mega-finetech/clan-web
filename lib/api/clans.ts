import { apiFetch } from "@/lib/api/server";
import type { ClanContext, Invite, Membership } from "@/lib/types";

export type MeUser = {
  id: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
};

export type ClanSummary = {
  id: string;
  name: string;
  context: ClanContext;
  role: "admin" | "member";
  memberCount: number;
};

export type PendingInvite = {
  id: string;
  clanName: string;
  invitedByEmail: string;
};

export async function getMe() {
  const data = await apiFetch<{ user: MeUser }>("/api/auth/me", { redirectOnUnauthorized: true });
  return data.user;
}

export async function getClans() {
  const data = await apiFetch<{ clans: ClanSummary[] }>("/api/clans");
  return data.clans;
}

export async function getPendingInvites() {
  const data = await apiFetch<{ invites: PendingInvite[] }>("/api/invites/pending");
  return data.invites;
}


export type BackendMessage = {
  id: string;
  clanId: string;
  senderId: string;
  senderName: string;
  content: string | null;
  mediaUrl: string | null;
  mediaType: 'voice_note' | 'image' | null;
  duration: number | null;
  fileSize: number | null;
  createdAt: string;
  deletedAt: string | null;
};

export function mapBackendMessage(m: BackendMessage) {
  return {
    id: m.id,
    clan_id: m.clanId,
    sender_id: m.senderId,
    sender_name: m.senderName,
    content: m.content,
    media_url: m.mediaUrl,
    media_type: m.mediaType,
    duration: m.duration,
    file_size: m.fileSize,
    created_at: m.createdAt,
    deleted_at: m.deletedAt,
    signed_url: m.mediaUrl,
  };
}

export async function getClanMessages(clanId: string, opts?: { limit?: number; beforeId?: string; afterId?: string }) {
  const params = new URLSearchParams();
  if (opts?.limit) params.set('limit', String(opts.limit));
  if (opts?.beforeId) params.set('beforeId', opts.beforeId);
  if (opts?.afterId) params.set('afterId', opts.afterId);
  const qs = params.toString();
  const data = await apiFetch<{ messages: BackendMessage[]; hasMore: boolean }>(
    `/api/clans/${clanId}/messages${qs ? `?${qs}` : ''}`
  );
  return { messages: data.messages.map(mapBackendMessage), hasMore: data.hasMore };
}

export async function getClanDetails(clanId: string, isAdmin: boolean) {
  type MemberDto = {
    id: string;
    userId: string;
    name: string;
    email: string;
    role: "admin" | "member";
    joinedAt: string;
  };
  type InviteDto = { id: string; email: string; createdAt: string };

  const [membersResult, invitesResult] = await Promise.all([
    apiFetch<{ members: MemberDto[]; capacity: { count: number; max: number } }>(
      `/api/clans/${clanId}/members`
    ),
    isAdmin
      ? apiFetch<{ invites: InviteDto[] }>(`/api/clans/${clanId}/invites`)
      : Promise.resolve({ invites: [] as InviteDto[] })
  ]);

  const members: Membership[] = membersResult.members.map((member) => ({
    id: member.id,
    clan_id: clanId,
    user_id: member.userId,
    role: member.role,
    joined_at: member.joinedAt
  }));

  const invites: Invite[] = invitesResult.invites.map((invite) => ({
    id: invite.id,
    clan_id: clanId,
    email: invite.email,
    invited_by: "",
    created_at: invite.createdAt
  }));

  return { members, invites, capacity: membersResult.capacity };
}
