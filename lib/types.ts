export type ActionState = {
  success: boolean;
  error?: string;
};

export type ClanContext = "School" | "Office" | "Family" | "Friends";

export type Clan = {
  id: string;
  name: string;
  context: ClanContext;
  created_at: string;
  created_by: string;
};

export type Membership = {
  id: string;
  clan_id: string;
  user_id: string;
  role: "admin" | "member";
  joined_at: string;
};

export type Invite = {
  id: string;
  clan_id: string;
  email: string;
  invited_by: string;
  created_at: string;
};

export type Message = {
  id: string;
  clan_id: string;
  sender_id: string;
  sender_name?: string | null;
  content: string | null;
  media_url: string | null;
  media_type: string | null;
  duration: number | null;
  file_size: number | null;
  created_at: string;
  deleted_at: string | null;
  signed_url?: string | null;
};
