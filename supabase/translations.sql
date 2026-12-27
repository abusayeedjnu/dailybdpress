create table if not exists public.translations(hash text primary key, en text not null);
alter table public.translations enable row level security;
revoke all on public.translations from anon, authenticated;
