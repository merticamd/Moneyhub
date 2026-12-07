-- =============================================================================
-- Moneyhub – kern: hulpfuncties, profielen, huishoudens, leden, uitnodigingen
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Hulpfuncties
-- ---------------------------------------------------------------------------

-- updated_at automatisch bijwerken
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Periode (YYYY-MM) uit een datum. to_char op een date met dit formaat hangt
-- niet af van tijdzone of locale, dus veilig als immutable (nodig voor
-- gegenereerde kolommen).
create or replace function public.period_of(d date)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select to_char(d, 'YYYY-MM');
$$;

-- Tekst naar uuid zonder fout (null bij ongeldige invoer). Gebruikt in
-- storage-policies waar het eerste padsegment het huishouden-id is.
create or replace function public.try_uuid(t text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  return t::uuid;
exception when others then
  return null;
end;
$$;

-- Lange, willekeurige token (256 bits uit twee v4-uuid's, zonder pgcrypto)
create or replace function public.random_token()
returns text
language sql
volatile
set search_path = ''
as $$
  select replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
$$;

-- Maandperiode 'YYYY-MM'
create domain public.month_period as text
  check (value ~ '^\d{4}-(0[1-9]|1[0-2])$');

-- ---------------------------------------------------------------------------
-- Profielen
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  locale text not null default 'nl-BE',
  timezone text not null default 'Europe/Brussels',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Huishoudens en leden
-- ---------------------------------------------------------------------------
create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger households_set_updated_at
  before update on public.households
  for each row execute function public.set_updated_at();

create table public.household_members (
  household_id uuid not null references public.households (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member', 'viewer')),
  joined_at timestamptz not null default now(),
  primary key (household_id, user_id)
);

create index household_members_user_idx on public.household_members (user_id);

-- Uitnodigingen (voor later; tabel bestaat al)
create table public.household_invites (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  email text not null,
  role text not null default 'member' check (role in ('owner', 'member', 'viewer')),
  token text not null unique default public.random_token(),
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_at timestamptz,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

create index household_invites_household_idx on public.household_invites (household_id);

-- ---------------------------------------------------------------------------
-- Rechtencontrole
-- ---------------------------------------------------------------------------

-- Is de ingelogde gebruiker lid van huishouden `hid` met minstens `min_role`?
-- Volgorde: viewer < member < owner. Security definer zodat de policies op
-- household_members zelf niet recursief worden.
create or replace function public.is_household_member(hid uuid, min_role text default 'viewer')
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.household_members m
    where m.household_id = hid
      and m.user_id = auth.uid()
      and (case m.role when 'owner' then 3 when 'member' then 2 when 'viewer' then 1 else 0 end)
          >= (case min_role when 'owner' then 3 when 'member' then 2 when 'viewer' then 1 else 99 end)
  );
$$;

-- Deelt de ingelogde gebruiker een huishouden met `other`? (namen van
-- medeleden tonen)
create or replace function public.shares_household_with(other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.household_members me
    join public.household_members them on them.household_id = me.household_id
    where me.user_id = auth.uid()
      and them.user_id = other
  );
$$;

revoke execute on function public.is_household_member(uuid, text) from public, anon;
revoke execute on function public.shares_household_with(uuid) from public, anon;
grant execute on function public.is_household_member(uuid, text) to authenticated, service_role;
grant execute on function public.shares_household_with(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.household_invites enable row level security;

-- profiles: eigen profiel + profielen van medeleden lezen, alleen eigen profiel wijzigen.
-- Aanmaken gebeurt via de registratie-trigger.
create policy "profiles_select" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or public.shares_household_with(id));

create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- households: leden lezen, owner wijzigt/verwijdert. Aanmaken via trigger
-- (later via een RPC die ook het lidmaatschap aanmaakt).
create policy "households_select" on public.households
  for select to authenticated
  using (public.is_household_member(id, 'viewer'));

create policy "households_update" on public.households
  for update to authenticated
  using (public.is_household_member(id, 'owner'))
  with check (public.is_household_member(id, 'owner'));

create policy "households_delete" on public.households
  for delete to authenticated
  using (public.is_household_member(id, 'owner'));

-- household_members: leden zien elkaar, alleen owner beheert leden
create policy "members_select" on public.household_members
  for select to authenticated
  using (public.is_household_member(household_id, 'viewer'));

create policy "members_insert" on public.household_members
  for insert to authenticated
  with check (public.is_household_member(household_id, 'owner'));

create policy "members_update" on public.household_members
  for update to authenticated
  using (public.is_household_member(household_id, 'owner'))
  with check (public.is_household_member(household_id, 'owner'));

create policy "members_delete" on public.household_members
  for delete to authenticated
  using (public.is_household_member(household_id, 'owner'));

-- household_invites: alleen owner
create policy "invites_owner_all" on public.household_invites
  for all to authenticated
  using (public.is_household_member(household_id, 'owner'))
  with check (public.is_household_member(household_id, 'owner'));
