-- Influeasy database setup
-- Run this once in Supabase: SQL Editor → New query → paste → Run.

-- Posts: one row per saved post, owned by the user who made it
create table if not exists public.posts (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('image', 'video')),
  thumbnail text not null,
  summary text not null default '',
  hook text not null default '',
  caption text not null default '',
  hashtags text[] not null default '{}',
  best_time text not null default '',
  date date,
  brief jsonb,
  media_path text,
  created_at timestamptz not null default now()
);

create index if not exists posts_user_id_idx on public.posts (user_id);

-- Row Level Security: the database itself only lets people see and change their own posts
alter table public.posts enable row level security;

drop policy if exists "Users manage their own posts" on public.posts;
create policy "Users manage their own posts"
  on public.posts
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Storage for original photos and videos (private, 50 MB per file on the free plan).
-- Files live in a folder named after the user's id: <user id>/<post id>
insert into storage.buckets (id, name, public, file_size_limit)
values ('media', 'media', false, 52428800)
on conflict (id) do nothing;

drop policy if exists "Users read their own media" on storage.objects;
create policy "Users read their own media"
  on storage.objects for select to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Users upload their own media" on storage.objects;
create policy "Users upload their own media"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Users update their own media" on storage.objects;
create policy "Users update their own media"
  on storage.objects for update to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Users delete their own media" on storage.objects;
create policy "Users delete their own media"
  on storage.objects for delete to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text);
