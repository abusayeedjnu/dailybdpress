create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  role text not null default 'reporter' check (role in ('admin', 'editor', 'reporter')),
  created_at timestamptz not null default now()
);

create table if not exists public.articles (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  excerpt text not null default '',
  content text not null default '',
  category text not null default 'বাংলাদেশ',
  image_url text,
  status text not null default 'draft' check (status in ('draft', 'published')),
  author_id uuid references public.profiles(id),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

grant usage on schema public to anon, authenticated;
grant select on table public.articles to anon;
grant select, insert, update, delete on table public.articles to authenticated;
grant select, insert on table public.profiles to authenticated;

insert into public.profiles (id, full_name, role)
select
  users.id,
  coalesce(users.raw_user_meta_data->>'full_name', users.email, ''),
  'reporter'
from auth.users users
where not exists (
  select 1 from public.profiles profiles
  where profiles.id = users.id
);

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('admin', 'editor', 'reporter')
  );
$$;

create or replace function public.is_editor()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('admin', 'editor')
  );
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    'reporter'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.articles enable row level security;

drop policy if exists "Public can read published articles" on public.articles;
create policy "Public can read published articles"
on public.articles for select
using (status = 'published');

drop policy if exists "Staff can read all articles" on public.articles;
create policy "Staff can read all articles"
on public.articles for select
to authenticated
using (public.is_staff());

drop policy if exists "Editors can insert articles" on public.articles;
create policy "Editors can insert articles"
on public.articles for insert
to authenticated
with check (
  public.is_editor()
  or (
    author_id = auth.uid()
    and status = 'draft'
  )
);

drop policy if exists "Editors can update articles" on public.articles;
create policy "Editors can update articles"
on public.articles for update
to authenticated
using (public.is_editor())
with check (public.is_editor());

drop policy if exists "Reporters can update own drafts" on public.articles;
create policy "Reporters can update own drafts"
on public.articles for update
to authenticated
using (
  author_id = auth.uid()
  and status = 'draft'
)
with check (
  author_id = auth.uid()
  and status = 'draft'
);

drop policy if exists "Admins can delete articles" on public.articles;
create policy "Admins can delete articles"
on public.articles for delete
to authenticated
using (
  exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  )
);

drop policy if exists "Users can read own profile" on public.profiles;
create policy "Users can read own profile"
on public.profiles for select
to authenticated
using (id = auth.uid());

drop policy if exists "Users can create own reporter profile" on public.profiles;
create policy "Users can create own reporter profile"
on public.profiles for insert
to authenticated
with check (
  id = auth.uid()
  and role = 'reporter'
);

insert into storage.buckets (id, name, public)
values ('news-images', 'news-images', true)
on conflict (id) do update set public = true;

update storage.buckets
set
  file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg','image/png','image/webp']
where id = 'news-images';

drop policy if exists "Public can view news images" on storage.objects;
create policy "Public can view news images"
on storage.objects for select
using (bucket_id = 'news-images');

drop policy if exists "Staff can upload news images" on storage.objects;
create policy "Staff can upload news images"
on storage.objects for insert
to authenticated
with check (bucket_id = 'news-images' and public.is_staff());

drop policy if exists "Admins can remove news images" on storage.objects;
create policy "Admins can remove news images"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'news-images'
  and exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  )
);
