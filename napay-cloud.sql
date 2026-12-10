-- Napay Cloud: jalankan seluruh SQL ini di Supabase SQL Editor.
create table if not exists public.napay_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name text not null default '',
  tokens bigint not null default 0 check (tokens >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.napay_profiles enable row level security;
drop policy if exists "Public can read leaderboard profiles" on public.napay_profiles;
create policy "Public can read leaderboard profiles" on public.napay_profiles
  for select to anon, authenticated using (true);
drop policy if exists "Users can update own display name" on public.napay_profiles;
create policy "Users can update own display name" on public.napay_profiles
  for update to authenticated using (auth.uid() = id)
  with check (auth.uid() = id);

create or replace function public.napay_create_profile()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.napay_profiles(id, username, display_name)
  values (
    new.id,
    lower(coalesce(new.raw_user_meta_data->>'username','')),
    coalesce(new.raw_user_meta_data->>'display_name', new.raw_user_meta_data->>'username','')
  );
  return new;
end;
$$;
drop trigger if exists napay_auth_user_created on auth.users;
create trigger napay_auth_user_created after insert on auth.users
for each row execute procedure public.napay_create_profile();

create or replace function public.napay_leaderboard(p_limit integer default 50)
returns table(username text, display_name text, tokens bigint, rank bigint)
language sql stable security definer set search_path = public
as $$
  select p.username, p.display_name, p.tokens,
         row_number() over (order by p.tokens desc, p.username asc) as rank
  from public.napay_profiles p
  order by p.tokens desc, p.username asc
  limit greatest(1, least(coalesce(p_limit,50),100));
$$;
grant execute on function public.napay_leaderboard(integer) to anon, authenticated;
grant select on public.napay_profiles to anon, authenticated;

-- Sengaja TIDAK menyediakan RPC publik untuk mengubah tokens.
-- Pemberian token/hasil pembelian harus divalidasi backend tepercaya.
