-- Already applied to the live project (migration: newsportal_features). For fresh setups, run after schema.sql.
alter table public.articles add column if not exists video_url text check (video_url is null or video_url ~ '^https://'), add column if not exists district text;
create table if not exists public.submissions(
 id uuid primary key default gen_random_uuid(),
 kind text not null check(kind in('tip','newsletter')),
 name text check(length(name)<=100),
 contact text not null check(length(contact) between 3 and 200),
 message text check(length(message)<=3000),
 created_at timestamptz not null default now());
alter table public.submissions enable row level security;
revoke all on public.submissions from anon, authenticated;
grant insert on public.submissions to anon, authenticated;
grant select, delete on public.submissions to authenticated;
create policy "Anyone can submit" on public.submissions for insert to anon, authenticated with check (true);
create policy "Editors read submissions" on public.submissions for select to authenticated using (public.is_editor());
create policy "Editors delete submissions" on public.submissions for delete to authenticated using (public.is_editor());
create policy "Editors remove news images" on storage.objects for delete to authenticated using (bucket_id='news-images' and public.is_editor());
