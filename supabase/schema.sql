create extension if not exists pgcrypto;

create table if not exists public.clans (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 50),
  context text not null check (context in ('School', 'Office', 'Family', 'Friends')),
  created_at timestamptz not null default now(),
  created_by uuid not null references auth.users(id) on delete cascade
);

create table if not exists public.memberships (
  id uuid primary key default gen_random_uuid(),
  clan_id uuid not null references public.clans(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('admin', 'member')),
  joined_at timestamptz not null default now(),
  unique (clan_id, user_id)
);

create table if not exists public.invites (
  id uuid primary key default gen_random_uuid(),
  clan_id uuid not null references public.clans(id) on delete cascade,
  email text not null,
  invited_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (clan_id, email)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  clan_id uuid not null references public.clans(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  content text,
  media_url text,
  media_type text,
  duration integer,
  file_size bigint,
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (
    nullif(trim(coalesce(content, '')), '') is not null
    or media_url is not null
  )
);

create index if not exists memberships_clan_id_idx on public.memberships(clan_id);
create index if not exists invites_clan_id_idx on public.invites(clan_id);
create index if not exists invites_email_idx on public.invites(lower(email));
create index if not exists messages_clan_created_idx on public.messages(clan_id, created_at desc);
create index if not exists messages_gallery_idx on public.messages(clan_id, media_type, created_at desc);

create or replace function public.is_clan_member(target_clan_id uuid)
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.memberships
    where clan_id = target_clan_id
      and user_id = auth.uid()
  );
$$;

create or replace function public.is_clan_admin(target_clan_id uuid)
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.memberships
    where clan_id = target_clan_id
      and user_id = auth.uid()
      and role = 'admin'
  );
$$;

create or replace function public.enforce_clan_member_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (select count(*) from public.memberships where clan_id = new.clan_id) >= 50 then
    raise exception 'Clan member limit reached';
  end if;

  return new;
end;
$$;

drop trigger if exists memberships_member_limit on public.memberships;
create trigger memberships_member_limit
before insert on public.memberships
for each row execute function public.enforce_clan_member_limit();

create or replace function public.storage_clan_id(object_name text)
returns uuid
language plpgsql
immutable
as $$
begin
  return (storage.foldername(object_name))[1]::uuid;
exception when others then
  return null;
end;
$$;

create or replace function public.create_clan_with_admin(clan_name text, clan_context text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  new_clan_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if clan_context not in ('School', 'Office', 'Family', 'Friends') then
    raise exception 'Choose a valid Clan context';
  end if;

  insert into public.clans (name, context, created_by)
  values (trim(clan_name), clan_context, auth.uid())
  returning id into new_clan_id;

  insert into public.memberships (clan_id, user_id, role)
  values (new_clan_id, auth.uid(), 'admin');

  return new_clan_id;
end;
$$;

drop function if exists public.create_clan_with_owner(text, text);

create or replace function public.accept_invite(invite_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  invite_record public.invites%rowtype;
  current_email text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  current_email := lower(coalesce(auth.jwt() ->> 'email', ''));

  select *
  into invite_record
  from public.invites
  where id = invite_id
    and lower(email) = current_email;

  if invite_record.id is null then
    raise exception 'Invite not found';
  end if;

  if (select count(*) from public.memberships where clan_id = invite_record.clan_id) >= 50 then
    raise exception 'Clan member limit reached';
  end if;

  insert into public.memberships (clan_id, user_id, role)
  values (invite_record.clan_id, auth.uid(), 'member');

  delete from public.invites where id = invite_record.id;

  return invite_record.clan_id;
end;
$$;

grant execute on function public.create_clan_with_admin(text, text) to authenticated;
grant execute on function public.accept_invite(uuid) to authenticated;

alter table public.clans enable row level security;
alter table public.memberships enable row level security;
alter table public.invites enable row level security;
alter table public.messages enable row level security;

drop policy if exists "Members can read clans" on public.clans;
create policy "Members can read clans"
on public.clans for select
using (
  public.is_clan_member(id)
  or exists (
    select 1 from public.invites
    where invites.clan_id = clans.id
      and lower(invites.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  )
);

drop policy if exists "Users can create clans" on public.clans;
create policy "Users can create clans"
on public.clans for insert
with check (created_by = auth.uid());

drop policy if exists "Owners can update clans" on public.clans;
create policy "Owners can update clans"
on public.clans for update
using (public.is_clan_admin(id))
with check (public.is_clan_admin(id));

drop policy if exists "Members can read memberships" on public.memberships;
create policy "Members can read memberships"
on public.memberships for select
using (
  public.is_clan_member(clan_id)
  or user_id = auth.uid()
);

drop policy if exists "Users can join created or invited clans" on public.memberships;
create policy "Users can join created or invited clans"
on public.memberships for insert
with check (
  user_id = auth.uid()
  and (
    exists (
      select 1 from public.clans
      where clans.id = memberships.clan_id
        and clans.created_by = auth.uid()
    )
    or exists (
      select 1 from public.invites
      where invites.clan_id = memberships.clan_id
        and lower(invites.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    )
  )
);

drop policy if exists "Admins can manage memberships" on public.memberships;
create policy "Admins can manage memberships"
on public.memberships for update
using (public.is_clan_admin(clan_id))
with check (public.is_clan_admin(clan_id));

drop policy if exists "Members and invitees can read invites" on public.invites;
create policy "Members and invitees can read invites"
on public.invites for select
using (
  public.is_clan_member(clan_id)
  or lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
);

drop policy if exists "Admins can invite below cap" on public.invites;
create policy "Admins can invite below cap"
on public.invites for insert
with check (
  invited_by = auth.uid()
  and public.is_clan_admin(clan_id)
  and (select count(*) from public.memberships where memberships.clan_id = invites.clan_id) < 50
);

drop policy if exists "Admins can remove invites" on public.invites;
create policy "Admins can remove invites"
on public.invites for delete
using (
  public.is_clan_admin(clan_id)
  or lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
);

drop policy if exists "Members can read messages" on public.messages;
create policy "Members can read messages"
on public.messages for select
using (public.is_clan_member(clan_id));

drop policy if exists "Members can send messages" on public.messages;
create policy "Members can send messages"
on public.messages for insert
with check (
  sender_id = auth.uid()
  and public.is_clan_member(clan_id)
);

drop policy if exists "Senders can soft delete messages" on public.messages;
create policy "Senders can soft delete messages"
on public.messages for update
using (
  sender_id = auth.uid()
  and public.is_clan_member(clan_id)
)
with check (
  sender_id = auth.uid()
  and public.is_clan_member(clan_id)
  and deleted_at is not null
);

revoke delete on public.messages from authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'clan-media',
  'clan-media',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'audio/mpeg', 'audio/mp4', 'audio/webm', 'audio/wav']
)
on conflict (id) do update
set public = false,
    file_size_limit = 10485760,
    allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'images',
  'images',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
set public = false,
    file_size_limit = 5242880,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Members can read images" on storage.objects;
create policy "Members can read images"
on storage.objects for select
using (
  bucket_id = 'images'
  and public.is_clan_member(public.storage_clan_id(name))
);

drop policy if exists "Members can upload images" on storage.objects;
create policy "Members can upload images"
on storage.objects for insert
with check (
  bucket_id = 'images'
  and public.is_clan_member(public.storage_clan_id(name))
  and owner = auth.uid()
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'voice-notes',
  'voice-notes',
  false,
  10485760,
  array['audio/mp4', 'audio/webm', 'audio/wav', 'audio/ogg']
)
on conflict (id) do update
set public = false,
    file_size_limit = 10485760,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Members can read voice notes" on storage.objects;
create policy "Members can read voice notes"
on storage.objects for select
using (
  bucket_id = 'voice-notes'
  and public.is_clan_member(public.storage_clan_id(name))
);

drop policy if exists "Members can upload voice notes" on storage.objects;
create policy "Members can upload voice notes"
on storage.objects for insert
with check (
  bucket_id = 'voice-notes'
  and public.is_clan_member(public.storage_clan_id(name))
  and owner = auth.uid()
);

drop policy if exists "Members can read clan media" on storage.objects;
create policy "Members can read clan media"
on storage.objects for select
using (
  bucket_id = 'clan-media'
  and public.is_clan_member(public.storage_clan_id(name))
);

drop policy if exists "Members can upload clan media" on storage.objects;
create policy "Members can upload clan media"
on storage.objects for insert
with check (
  bucket_id = 'clan-media'
  and public.is_clan_member(public.storage_clan_id(name))
  and owner = auth.uid()
);
