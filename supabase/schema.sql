-- Repcraft OPTIONAL cloud schema for Supabase (free tier is sufficient).
-- Run in the Supabase SQL editor. Row Level Security protects every table.

create table if not exists public.user_backups (
  user_id uuid primary key references auth.users on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.user_backups enable row level security;
create policy "own backup" on public.user_backups for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  username text unique not null check (username ~ '^[a-z0-9_]{3,24}$'),
  display_name text,
  created_at timestamptz default now()
);
alter table public.profiles enable row level security;
create policy "profiles readable by signed-in users" on public.profiles for select using (auth.role() = 'authenticated');
create policy "edit own profile" on public.profiles for all using (auth.uid() = id) with check (auth.uid() = id);

create table if not exists public.follows (
  follower_id uuid references public.profiles on delete cascade,
  followee_id uuid references public.profiles on delete cascade,
  created_at timestamptz default now(),
  primary key (follower_id, followee_id)
);
alter table public.follows enable row level security;
create policy "see own follows" on public.follows for select using (auth.uid() = follower_id or auth.uid() = followee_id);
create policy "manage own follows" on public.follows for all using (auth.uid() = follower_id) with check (auth.uid() = follower_id);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  summary jsonb not null,
  created_at timestamptz default now()
);
alter table public.posts enable row level security;
create policy "read own and followed posts" on public.posts for select using (
  auth.uid() = user_id or exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.followee_id = posts.user_id)
);
create policy "write own posts" on public.posts for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.likes (
  post_id uuid references public.posts on delete cascade,
  user_id uuid references public.profiles on delete cascade,
  primary key (post_id, user_id)
);
alter table public.likes enable row level security;
create policy "read likes" on public.likes for select using (auth.role() = 'authenticated');
create policy "own likes" on public.likes for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid references public.posts on delete cascade,
  user_id uuid references public.profiles on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz default now()
);
alter table public.comments enable row level security;
create policy "read comments on visible posts" on public.comments for select using (exists (select 1 from public.posts p where p.id = post_id));
create policy "own comments" on public.comments for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.shared_routines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles on delete cascade,
  name text not null,
  routine jsonb not null,
  exercise_names jsonb not null default '{}',
  created_at timestamptz default now()
);
alter table public.shared_routines enable row level security;
create policy "shared routines readable" on public.shared_routines for select using (auth.role() = 'authenticated');
create policy "own shared routines" on public.shared_routines for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Feed view: posts visible to the caller (RLS of posts applies) with counts.
create or replace view public.feed with (security_invoker = true) as
select p.id, p.user_id, p.summary, p.created_at,
  json_build_object('username', pr.username, 'display_name', pr.display_name) as profiles,
  (select count(*) from public.likes l where l.post_id = p.id)::int as like_count,
  (select count(*) from public.comments c where c.post_id = p.id)::int as comment_count,
  exists (select 1 from public.likes l where l.post_id = p.id and l.user_id = auth.uid()) as liked_by_me
from public.posts p join public.profiles pr on pr.id = p.user_id;
