-- ARISE cloud schema (Supabase / Postgres).
-- Run once: Supabase dashboard → SQL Editor → paste this file → Run. Safe to re-run.
--
-- Tables
--   profiles     GitHub identity of each player (login, name, avatar). Readable by signed-in players
--                so friends can be found by GitHub username. Written only by the auth trigger,
--                so nobody can claim someone else's GitHub username.
--   saves        The full game save. Only its owner can read or write it.
--   progress     The public progress card (level, rank, class, streak, stats, recent training).
--                Readable by its owner and accepted friends only.
--   friendships  Friend requests and friendships. Created/accepted only through the functions below.

-- ---------- tables ----------
create table if not exists public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  github_login text not null,
  display_name text,
  avatar_url   text,
  created_at   timestamptz not null default now()
);
create index if not exists profiles_login_idx on public.profiles (lower(github_login));

create table if not exists public.saves (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.progress (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  snapshot   jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.friendships (
  id         bigint generated always as identity primary key,
  requester  uuid not null references public.profiles (id) on delete cascade,
  addressee  uuid not null references public.profiles (id) on delete cascade,
  status     text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  unique (requester, addressee),
  check (requester <> addressee)
);
create index if not exists friendships_addressee_idx on public.friendships (addressee);

-- ---------- profile from GitHub (trusted metadata set by Supabase Auth) ----------
create or replace function public.handle_auth_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, github_login, display_name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'user_name', new.raw_user_meta_data ->> 'preferred_username', new.id::text),
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do update
    set github_login = excluded.github_login,
        display_name = excluded.display_name,
        avatar_url   = excluded.avatar_url;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_auth_user();

drop trigger if exists on_auth_user_updated on auth.users;
create trigger on_auth_user_updated after update of raw_user_meta_data on auth.users
  for each row execute function public.handle_auth_user();

-- Backfill users who signed up before this script ran.
insert into public.profiles (id, github_login, display_name, avatar_url)
select id,
       coalesce(raw_user_meta_data ->> 'user_name', raw_user_meta_data ->> 'preferred_username', id::text),
       coalesce(raw_user_meta_data ->> 'full_name', raw_user_meta_data ->> 'name'),
       raw_user_meta_data ->> 'avatar_url'
from auth.users
on conflict (id) do nothing;

-- ---------- helpers ----------
create or replace function public.are_friends(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.friendships f
    where f.status = 'accepted'
      and ((f.requester = a and f.addressee = b) or (f.requester = b and f.addressee = a))
  );
$$;

-- Send a request by GitHub username. If they already invited you, it becomes a friendship.
-- Returns: sent | accepted | already_friends | already_sent | not_found | self
create or replace function public.send_friend_request(target_login text)
returns text language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  target uuid;
  existing public.friendships%rowtype;
begin
  if me is null then raise exception 'not signed in'; end if;
  select id into target from public.profiles
    where lower(github_login) = lower(trim(target_login))
    order by created_at desc limit 1;
  if target is null then return 'not_found'; end if;
  if target = me then return 'self'; end if;

  select * into existing from public.friendships
    where (requester = me and addressee = target) or (requester = target and addressee = me)
    limit 1;
  if found then
    if existing.status = 'accepted' then return 'already_friends'; end if;
    if existing.requester = me then return 'already_sent'; end if;
    update public.friendships set status = 'accepted' where id = existing.id;
    return 'accepted';
  end if;

  insert into public.friendships (requester, addressee) values (me, target);
  return 'sent';
end $$;

create or replace function public.accept_friend_request(req_id bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.friendships set status = 'accepted'
    where id = req_id and addressee = auth.uid() and status = 'pending';
  if not found then raise exception 'request not found'; end if;
end $$;

revoke all on function public.send_friend_request(text) from public, anon;
revoke all on function public.accept_friend_request(bigint) from public, anon;
revoke all on function public.are_friends(uuid, uuid) from public, anon;
grant execute on function public.send_friend_request(text) to authenticated;
grant execute on function public.accept_friend_request(bigint) to authenticated;
grant execute on function public.are_friends(uuid, uuid) to authenticated;

-- ---------- row level security ----------
alter table public.profiles    enable row level security;
alter table public.saves       enable row level security;
alter table public.progress    enable row level security;
alter table public.friendships enable row level security;

drop policy if exists "profiles: signed-in can read" on public.profiles;
create policy "profiles: signed-in can read" on public.profiles
  for select to authenticated using (true);

drop policy if exists "saves: owner read" on public.saves;
drop policy if exists "saves: owner insert" on public.saves;
drop policy if exists "saves: owner update" on public.saves;
drop policy if exists "saves: owner delete" on public.saves;
create policy "saves: owner read"   on public.saves for select to authenticated using (user_id = auth.uid());
create policy "saves: owner insert" on public.saves for insert to authenticated with check (user_id = auth.uid());
create policy "saves: owner update" on public.saves for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "saves: owner delete" on public.saves for delete to authenticated using (user_id = auth.uid());

drop policy if exists "progress: owner or friends read" on public.progress;
drop policy if exists "progress: owner insert" on public.progress;
drop policy if exists "progress: owner update" on public.progress;
create policy "progress: owner or friends read" on public.progress
  for select to authenticated using (user_id = auth.uid() or public.are_friends(auth.uid(), user_id));
create policy "progress: owner insert" on public.progress for insert to authenticated with check (user_id = auth.uid());
create policy "progress: owner update" on public.progress for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "friendships: participants read" on public.friendships;
drop policy if exists "friendships: participants delete" on public.friendships;
create policy "friendships: participants read" on public.friendships
  for select to authenticated using (auth.uid() in (requester, addressee));
create policy "friendships: participants delete" on public.friendships
  for delete to authenticated using (auth.uid() in (requester, addressee));
-- No insert/update policies: requests go through send_friend_request / accept_friend_request.
