-- =============================================================================
-- Moneyhub – volledige database-installatie in één keer.
-- Gebruik: Supabase → SQL Editor → New query → alles plakken → Run.
-- Voer dit maar één keer uit op een leeg project. Bij een fout wordt niets
-- bewaard (alles zit in één transactie).
-- Gegenereerd door scripts/build-setup-sql.sh – niet met de hand aanpassen.
-- =============================================================================
begin;

-- >>> 20261207100000_core.sql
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

-- >>> 20261207100100_data.sql
-- =============================================================================
-- Moneyhub – gegevenstabellen + RLS + registratie-trigger
-- =============================================================================

-- Vaste lijst categorieën (aanpasbaar via een latere migratie)
create domain public.bill_category as text
  check (value in (
    'Wonen',
    'Energie & water',
    'Telecom & internet',
    'Verzekeringen',
    'Auto & vervoer',
    'Belastingen',
    'Abonnementen',
    'Gezondheid',
    'Overig'
  ));

create domain public.recurrence_frequency as text
  check (value in ('monthly', 'quarterly', 'semiannual', 'yearly'));

-- ---------------------------------------------------------------------------
-- Terugkerende kosten (sjablonen)
-- ---------------------------------------------------------------------------
create table public.recurring_bills (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  name text not null check (length(trim(name)) > 0),
  amount numeric(12, 2) not null check (amount >= 0),
  amount_is_estimate boolean not null default false,
  frequency public.recurrence_frequency not null default 'monthly',
  day_of_month int not null check (day_of_month between 1 and 31),
  category public.bill_category not null default 'Overig',
  structured_ref text,
  iban text,
  note text,
  active boolean not null default true,
  start_period public.month_period not null,
  end_period public.month_period,

  check (end_period is null or end_period >= start_period),
  -- nodig voor samengestelde foreign keys (zelfde huishouden afdwingen)
  unique (id, household_id)
);

create index recurring_bills_household_idx on public.recurring_bills (household_id);

-- ---------------------------------------------------------------------------
-- Facturen
-- ---------------------------------------------------------------------------
create table public.bills (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  name text not null check (length(trim(name)) > 0),
  amount numeric(12, 2) not null check (amount >= 0),
  amount_is_estimate boolean not null default false,
  due_date date not null,
  invoice_date date,
  category public.bill_category not null default 'Overig',
  structured_ref text,
  iban text,
  note text,
  status text not null default 'open' check (status in ('open', 'paid')),
  paid_at timestamptz,
  document_path text,
  recurring_id uuid,
  period public.month_period generated always as (public.period_of(due_date)) stored,

  check ((status = 'paid') = (paid_at is not null)),
  -- een factuur kan alleen aan een sjabloon van hetzelfde huishouden hangen
  foreign key (recurring_id, household_id)
    references public.recurring_bills (id, household_id) on delete set null (recurring_id)
);

create index bills_household_due_idx on public.bills (household_id, due_date);
create index bills_household_period_idx on public.bills (household_id, period);
create unique index bills_recurring_period_uidx
  on public.bills (recurring_id, period) where recurring_id is not null;

-- ---------------------------------------------------------------------------
-- Inkomsten
-- ---------------------------------------------------------------------------
create table public.recurring_income (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  description text not null check (length(trim(description)) > 0),
  amount numeric(12, 2) not null check (amount >= 0),
  frequency public.recurrence_frequency not null default 'monthly',
  day_of_month int not null check (day_of_month between 1 and 31),
  active boolean not null default true,
  start_period public.month_period not null,
  end_period public.month_period,

  check (end_period is null or end_period >= start_period),
  unique (id, household_id)
);

create index recurring_income_household_idx on public.recurring_income (household_id);

create table public.income (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  description text not null check (length(trim(description)) > 0),
  amount numeric(12, 2) not null check (amount >= 0),
  received_on date not null,
  period public.month_period generated always as (public.period_of(received_on)) stored,
  recurring_id uuid,

  foreign key (recurring_id, household_id)
    references public.recurring_income (id, household_id) on delete set null (recurring_id)
);

create index income_household_date_idx on public.income (household_id, received_on);
create index income_household_period_idx on public.income (household_id, period);
create unique index income_recurring_period_uidx
  on public.income (recurring_id, period) where recurring_id is not null;

-- ---------------------------------------------------------------------------
-- Maandinstellingen (startsaldo)
-- ---------------------------------------------------------------------------
create table public.month_settings (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  period public.month_period not null,
  start_balance numeric(12, 2),

  unique (household_id, period)
);

-- ---------------------------------------------------------------------------
-- Kalenderabonnement (iCal)
-- ---------------------------------------------------------------------------
create table public.calendar_feeds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  household_id uuid not null references public.households (id) on delete cascade,
  token text not null unique default public.random_token(),
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

create index calendar_feeds_user_idx on public.calendar_feeds (user_id);

-- ---------------------------------------------------------------------------
-- Persoonlijke tabellen: push-abonnementen en reminder-instellingen
-- ---------------------------------------------------------------------------
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  platform text not null default 'web' check (platform in ('web', 'android', 'ios')),
  endpoint text,
  keys jsonb,
  device_token text,
  user_agent text,
  last_seen timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  check (
    (platform = 'web' and endpoint is not null and keys is not null)
    or (platform in ('android', 'ios') and device_token is not null)
  ),
  unique (user_id, endpoint),
  unique (user_id, device_token)
);

create table public.reminder_settings (
  user_id uuid primary key references auth.users (id) on delete cascade default auth.uid(),
  days_before int not null default 3 check (days_before between 0 and 60),
  on_due_day boolean not null default true,
  overdue_daily boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Log van verstuurde meldingen (alleen de server/cron schrijft hier)
create table public.reminder_log (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references public.bills (id) on delete cascade,
  kind text not null check (kind in ('before', 'due', 'overdue')),
  sent_on date not null,
  created_at timestamptz not null default now(),
  unique (bill_id, kind, sent_on)
);

-- ---------------------------------------------------------------------------
-- updated_at-triggers
-- ---------------------------------------------------------------------------
create trigger recurring_bills_set_updated_at before update on public.recurring_bills
  for each row execute function public.set_updated_at();
create trigger bills_set_updated_at before update on public.bills
  for each row execute function public.set_updated_at();
create trigger recurring_income_set_updated_at before update on public.recurring_income
  for each row execute function public.set_updated_at();
create trigger income_set_updated_at before update on public.income
  for each row execute function public.set_updated_at();
create trigger month_settings_set_updated_at before update on public.month_settings
  for each row execute function public.set_updated_at();
create trigger push_subscriptions_set_updated_at before update on public.push_subscriptions
  for each row execute function public.set_updated_at();
create trigger reminder_settings_set_updated_at before update on public.reminder_settings
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS voor huishouden-gegevens: lezen als lid, schrijven als member/owner
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['recurring_bills', 'bills', 'recurring_income', 'income', 'month_settings']
  loop
    execute format('alter table public.%I enable row level security', t);

    execute format($p$
      create policy "%1$s_select" on public.%1$I
        for select to authenticated
        using (public.is_household_member(household_id, 'viewer'))
    $p$, t);

    execute format($p$
      create policy "%1$s_insert" on public.%1$I
        for insert to authenticated
        with check (
          public.is_household_member(household_id, 'member')
          and created_by is not distinct from (select auth.uid())
        )
    $p$, t);

    execute format($p$
      create policy "%1$s_update" on public.%1$I
        for update to authenticated
        using (public.is_household_member(household_id, 'member'))
        with check (public.is_household_member(household_id, 'member'))
    $p$, t);

    execute format($p$
      create policy "%1$s_delete" on public.%1$I
        for delete to authenticated
        using (public.is_household_member(household_id, 'member'))
    $p$, t);
  end loop;
end;
$$;

-- calendar_feeds: persoonlijk, en alleen voor een huishouden waar je lid van bent
alter table public.calendar_feeds enable row level security;

create policy "calendar_feeds_own" on public.calendar_feeds
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and public.is_household_member(household_id, 'viewer')
  );

-- push_subscriptions en reminder_settings: alleen eigen rijen
alter table public.push_subscriptions enable row level security;

create policy "push_subscriptions_own" on public.push_subscriptions
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

alter table public.reminder_settings enable row level security;

create policy "reminder_settings_own" on public.reminder_settings
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- reminder_log: RLS aan zonder policies → alleen de service role (cron)
alter table public.reminder_log enable row level security;

-- Anonieme bezoekers krijgen nergens toegang (alles loopt via login of de
-- service role).
revoke all on all tables in schema public from anon;
alter default privileges for role postgres in schema public revoke all on tables from anon;

-- ---------------------------------------------------------------------------
-- Registratie: profiel, persoonlijk huishouden en reminder-instellingen
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_household_id uuid;
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), split_part(new.email, '@', 1))
  );

  insert into public.households (name, created_by)
  values ('Mijn huishouden', new.id)
  returning id into new_household_id;

  insert into public.household_members (household_id, user_id, role)
  values (new_household_id, new.id, 'owner');

  insert into public.reminder_settings (user_id)
  values (new.id);

  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- >>> 20261207100200_storage.sql
-- =============================================================================
-- Moneyhub – Storage: privé-bucket voor documenten
-- Pad: {household_id}/{uuid}.{ext}
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'documents',
  'documents',
  false,
  10485760, -- 10 MB
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
on conflict (id) do nothing;

create policy "documents_select" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'documents'
    and public.is_household_member(public.try_uuid((storage.foldername(name))[1]), 'viewer')
  );

create policy "documents_insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'documents'
    and public.is_household_member(public.try_uuid((storage.foldername(name))[1]), 'member')
  );

create policy "documents_update" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'documents'
    and public.is_household_member(public.try_uuid((storage.foldername(name))[1]), 'member')
  )
  with check (
    bucket_id = 'documents'
    and public.is_household_member(public.try_uuid((storage.foldername(name))[1]), 'member')
  );

create policy "documents_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'documents'
    and public.is_household_member(public.try_uuid((storage.foldername(name))[1]), 'member')
  );

-- >>> 20261207120000_archive.sql
-- =============================================================================
-- Moneyhub – archief: mappen en documenten
-- - Facturen-documenten (kind 'invoice') hangen aan een factuur, niet aan een map.
-- - Overige documenten zitten in mappen (met submappen) die de gebruiker zelf
--   beheert. "Loonfiches" is een vaste systeemmap.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Mappen
-- ---------------------------------------------------------------------------
create table public.document_folders (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  parent_id uuid,
  name text not null check (length(trim(name)) between 1 and 80),
  -- 'payslips' = de vaste map Loonfiches; 'custom' = zelf aangemaakt
  kind text not null default 'custom' check (kind in ('custom', 'payslips')),
  is_system boolean not null default false,
  sort_order int not null default 0,

  unique (id, household_id),
  check (parent_id is null or parent_id <> id),
  -- submap altijd binnen hetzelfde huishouden; submappen verdwijnen mee
  foreign key (parent_id, household_id)
    references public.document_folders (id, household_id) on delete cascade
);

-- Geen twee mappen met dezelfde naam (hoofdletterongevoelig) op dezelfde plek
create unique index document_folders_name_uidx
  on public.document_folders (
    household_id,
    coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid),
    lower(trim(name))
  );
create index document_folders_parent_idx on public.document_folders (household_id, parent_id);

-- Een map mag niet in zichzelf of in een eigen submap terechtkomen
create or replace function public.prevent_folder_cycle()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  cur uuid := new.parent_id;
  depth int := 0;
begin
  while cur is not null loop
    if cur = new.id then
      raise exception 'Een map kan niet in zichzelf of in een eigen submap staan'
        using errcode = 'check_violation';
    end if;
    depth := depth + 1;
    if depth > 50 then
      raise exception 'Mappen zijn te diep genest' using errcode = 'check_violation';
    end if;
    select f.parent_id into cur from public.document_folders f where f.id = cur;
  end loop;
  return new;
end;
$$;

create trigger document_folders_no_cycle
  before insert or update of parent_id on public.document_folders
  for each row execute function public.prevent_folder_cycle();

create trigger document_folders_set_updated_at
  before update on public.document_folders
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Documenten
-- ---------------------------------------------------------------------------
-- Facturen en inkomsten krijgen een (id, household_id)-sleutel voor de koppeling
alter table public.bills add constraint bills_id_household_key unique (id, household_id);
alter table public.income add constraint income_id_household_key unique (id, household_id);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  title text not null check (length(trim(title)) between 1 and 200),
  kind text not null default 'document' check (kind in ('invoice', 'payslip', 'document')),
  folder_id uuid,
  document_date date,
  valid_until date,
  note text,

  -- bestand in de privé-bucket `documents`: {household_id}/{uuid}.{ext}
  file_path text not null,
  file_name text,
  mime_type text,
  size_bytes bigint check (size_bytes is null or size_bytes between 0 and 10485760),

  bill_id uuid,
  income_id uuid,

  -- facturen staan onder "Facturen", niet in een map
  check (kind <> 'invoice' or folder_id is null),
  check (file_path like household_id::text || '/%'),

  -- een niet-lege map kan niet verwijderd worden (eerst documenten verplaatsen)
  foreign key (folder_id, household_id)
    references public.document_folders (id, household_id) on delete restrict,
  foreign key (bill_id, household_id)
    references public.bills (id, household_id) on delete set null (bill_id),
  foreign key (income_id, household_id)
    references public.income (id, household_id) on delete set null (income_id)
);

create index documents_household_folder_idx on public.documents (household_id, folder_id);
create index documents_bill_idx on public.documents (bill_id) where bill_id is not null;
create index documents_income_idx on public.documents (income_id) where income_id is not null;

create trigger documents_set_updated_at
  before update on public.documents
  for each row execute function public.set_updated_at();

-- Het losse bestandspad op een factuur wordt vervangen door documents.bill_id
alter table public.bills drop column document_path;

-- ---------------------------------------------------------------------------
-- RLS: lezen als lid, schrijven als member/owner
-- ---------------------------------------------------------------------------
alter table public.document_folders enable row level security;
alter table public.documents enable row level security;

create policy "document_folders_select" on public.document_folders
  for select to authenticated
  using (public.is_household_member(household_id, 'viewer'));

create policy "document_folders_insert" on public.document_folders
  for insert to authenticated
  with check (
    public.is_household_member(household_id, 'member')
    and created_by is not distinct from (select auth.uid())
    and is_system = false
  );

create policy "document_folders_update" on public.document_folders
  for update to authenticated
  using (public.is_household_member(household_id, 'member'))
  with check (public.is_household_member(household_id, 'member'));

-- systeemmappen (Loonfiches) kunnen niet verwijderd worden
create policy "document_folders_delete" on public.document_folders
  for delete to authenticated
  using (public.is_household_member(household_id, 'member') and is_system = false);

create policy "documents_select" on public.documents
  for select to authenticated
  using (public.is_household_member(household_id, 'viewer'));

create policy "documents_insert" on public.documents
  for insert to authenticated
  with check (
    public.is_household_member(household_id, 'member')
    and created_by is not distinct from (select auth.uid())
  );

create policy "documents_update" on public.documents
  for update to authenticated
  using (public.is_household_member(household_id, 'member'))
  with check (public.is_household_member(household_id, 'member'));

create policy "documents_delete" on public.documents
  for delete to authenticated
  using (public.is_household_member(household_id, 'member'));

-- is_system en kind van een map mogen gebruikers niet wijzigen
create or replace function public.protect_system_folder()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.uid() is not null and (new.is_system is distinct from old.is_system or new.kind is distinct from old.kind) then
    raise exception 'Het type van een map kan niet gewijzigd worden' using errcode = 'insufficient_privilege';
  end if;
  return new;
end;
$$;

create trigger document_folders_protect_system
  before update on public.document_folders
  for each row execute function public.protect_system_folder();

revoke all on public.document_folders, public.documents from anon;

-- ---------------------------------------------------------------------------
-- Standaardmappen bij een nieuw huishouden
-- ---------------------------------------------------------------------------
create or replace function public.create_default_folders(hid uuid, owner uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.document_folders (household_id, created_by, name, kind, is_system, sort_order)
  values (hid, owner, 'Loonfiches', 'payslips', true, 0)
  on conflict do nothing;

  insert into public.document_folders (household_id, created_by, name, sort_order)
  values
    (hid, owner, 'Verzekeringen', 1),
    (hid, owner, 'Auto', 2),
    (hid, owner, 'Wonen', 3),
    (hid, owner, 'Garanties', 4),
    (hid, owner, 'Belastingen', 5)
  on conflict do nothing;
end;
$$;

revoke execute on function public.create_default_folders(uuid, uuid) from public, anon, authenticated;

-- Registratie-trigger opnieuw, nu met standaardmappen
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_household_id uuid;
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), split_part(new.email, '@', 1))
  );

  insert into public.households (name, created_by)
  values ('Mijn huishouden', new.id)
  returning id into new_household_id;

  insert into public.household_members (household_id, user_id, role)
  values (new_household_id, new.id, 'owner');

  insert into public.reminder_settings (user_id)
  values (new.id);

  perform public.create_default_folders(new_household_id, new.id);

  return new;
end;
$$;

-- Bestaande huishoudens (geregistreerd vóór deze migratie) krijgen ook de mappen
select public.create_default_folders(h.id, h.created_by)
from public.households h
where not exists (select 1 from public.document_folders f where f.household_id = h.id);

-- >>> 20261207140000_visa_en_agenda.sql
-- =============================================================================
-- Moneyhub – Visa-kosten en agenda-abonnement (iCal)
-- =============================================================================

-- Kosten die met de Visa-kaart betaald werden (apart overzicht + totaal)
alter table public.bills add column via_visa boolean not null default false;
alter table public.recurring_bills add column via_visa boolean not null default false;

create index bills_household_visa_idx on public.bills (household_id, period) where via_visa;

-- ---------------------------------------------------------------------------
-- iCal-feed: de route /api/ical/{token}.ics is openbaar (agenda-apps sturen
-- geen login mee). Deze functie geeft enkel de open facturen van het
-- huishouden waarvoor het geheime token geldig is. Geen service-key nodig.
-- ---------------------------------------------------------------------------
create or replace function public.ical_feed(p_token text)
returns table (
  id uuid,
  name text,
  amount numeric,
  due_date date,
  structured_ref text,
  is_recurring boolean,
  household_name text
)
language sql
stable
security definer
set search_path = ''
as $$
  select b.id, b.name, b.amount, b.due_date, b.structured_ref, b.recurring_id is not null, h.name
  from public.calendar_feeds f
  join public.households h on h.id = f.household_id
  join public.household_members m on m.household_id = f.household_id and m.user_id = f.user_id
  join public.bills b on b.household_id = f.household_id
  where length(p_token) >= 32
    and f.token = p_token
    and f.revoked_at is null
    and b.status = 'open'
    and b.due_date >= (now() at time zone 'Europe/Brussels')::date - 60
  order by b.due_date, b.name
  limit 2000;
$$;

revoke execute on function public.ical_feed(text) from public;
grant execute on function public.ical_feed(text) to anon, authenticated;

-- >>> 20261207160000_categorieen.sql
-- =============================================================================
-- Moneyhub – eigen categorieën per huishouden (aanpasbaar in Instellingen)
-- =============================================================================

-- De vaste lijst (domein) maakt plaats voor vrije tekst + een tabel per huishouden
alter table public.bills alter column category type text;
alter table public.recurring_bills alter column category type text;
drop domain if exists public.bill_category;

alter table public.bills drop constraint if exists bills_category_len;
alter table public.bills add constraint bills_category_len
  check (char_length(category) between 1 and 40);
alter table public.recurring_bills drop constraint if exists recurring_bills_category_len;
alter table public.recurring_bills add constraint recurring_bills_category_len
  check (char_length(category) between 1 and 40);

create table if not exists public.bill_categories (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40 and name = btrim(name)),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create unique index if not exists bill_categories_name_uidx
  on public.bill_categories (household_id, lower(name));

alter table public.bill_categories enable row level security;

drop policy if exists "bill_categories_select" on public.bill_categories;
create policy "bill_categories_select" on public.bill_categories
  for select to authenticated
  using (public.is_household_member(household_id, 'viewer'));

drop policy if exists "bill_categories_insert" on public.bill_categories;
create policy "bill_categories_insert" on public.bill_categories
  for insert to authenticated
  with check (public.is_household_member(household_id, 'member'));

drop policy if exists "bill_categories_update" on public.bill_categories;
create policy "bill_categories_update" on public.bill_categories
  for update to authenticated
  using (public.is_household_member(household_id, 'member') and name <> 'Overig')
  with check (public.is_household_member(household_id, 'member') and name <> 'Overig');

-- "Overig" is de vangnet-categorie en blijft altijd bestaan
drop policy if exists "bill_categories_delete" on public.bill_categories;
create policy "bill_categories_delete" on public.bill_categories
  for delete to authenticated
  using (public.is_household_member(household_id, 'member') and name <> 'Overig');

revoke all on public.bill_categories from anon;

-- ---------------------------------------------------------------------------
-- Standaardcategorieën voor een (nieuw) huishouden
-- ---------------------------------------------------------------------------
create or replace function public.create_default_categories(hid uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.bill_categories (household_id, name, sort_order)
  values
    (hid, 'Wonen', 1),
    (hid, 'Energie & water', 2),
    (hid, 'Telecom & internet', 3),
    (hid, 'Verzekeringen', 4),
    (hid, 'Auto & vervoer', 5),
    (hid, 'Belastingen', 6),
    (hid, 'Abonnementen', 7),
    (hid, 'Gezondheid', 8),
    (hid, 'Overig', 1000)
  on conflict do nothing;
end;
$$;

revoke execute on function public.create_default_categories(uuid) from public, anon, authenticated;

create or replace function public.households_default_categories()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.create_default_categories(new.id);
  return new;
end;
$$;

revoke execute on function public.households_default_categories() from public, anon, authenticated;

drop trigger if exists households_default_categories on public.households;
create trigger households_default_categories
  after insert on public.households
  for each row execute function public.households_default_categories();

-- Bestaande huishoudens: standaardlijst + elke categorie die al gebruikt wordt
select public.create_default_categories(h.id)
from public.households h
where not exists (select 1 from public.bill_categories c where c.household_id = h.id);

insert into public.bill_categories (household_id, name, sort_order)
select distinct u.household_id, u.category, 500
from (
  select household_id, category from public.bills
  union
  select household_id, category from public.recurring_bills
) u
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- Hernoemen: categorie + alle facturen en vaste kosten in één keer.
-- security invoker: de gewone RLS-regels blijven gelden.
-- ---------------------------------------------------------------------------
create or replace function public.rename_bill_category(p_id uuid, p_name text)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  cat public.bill_categories;
  new_name text := btrim(p_name);
begin
  select * into cat from public.bill_categories where id = p_id;
  if not found or not public.is_household_member(cat.household_id, 'member') then
    raise exception 'Onbekende categorie' using errcode = 'no_data_found';
  end if;
  if cat.name = 'Overig' then
    raise exception '"Overig" kan niet hernoemd worden' using errcode = 'insufficient_privilege';
  end if;
  if new_name = cat.name then
    return;
  end if;

  update public.bill_categories set name = new_name where id = p_id;
  update public.bills set category = new_name
    where household_id = cat.household_id and category = cat.name;
  update public.recurring_bills set category = new_name
    where household_id = cat.household_id and category = cat.name;
end;
$$;

-- Verwijderen: facturen en vaste kosten van die categorie gaan naar "Overig"
create or replace function public.delete_bill_category(p_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  cat public.bill_categories;
begin
  select * into cat from public.bill_categories where id = p_id;
  if not found or not public.is_household_member(cat.household_id, 'member') then
    raise exception 'Onbekende categorie' using errcode = 'no_data_found';
  end if;
  if cat.name = 'Overig' then
    raise exception '"Overig" kan niet verwijderd worden' using errcode = 'insufficient_privilege';
  end if;

  update public.bills set category = 'Overig'
    where household_id = cat.household_id and category = cat.name;
  update public.recurring_bills set category = 'Overig'
    where household_id = cat.household_id and category = cat.name;
  delete from public.bill_categories where id = p_id;

  insert into public.bill_categories (household_id, name, sort_order)
  values (cat.household_id, 'Overig', 1000)
  on conflict do nothing;
end;
$$;

revoke execute on function public.rename_bill_category(uuid, text) from public, anon;
revoke execute on function public.delete_bill_category(uuid) from public, anon;
grant execute on function public.rename_bill_category(uuid, text) to authenticated;
grant execute on function public.delete_bill_category(uuid) to authenticated;

-- >>> eenmalig-alleen-ik.sql
-- ---------------------------------------------------------------------------
-- Eén gebruiker: na het eerste account kan niemand nog registreren.
-- (Later meerdere gebruikers? Voer dan uit:
--    drop trigger if exists moneyhub_single_user on auth.users;)
-- ---------------------------------------------------------------------------
create or replace function public.limit_to_single_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from auth.users) then
    raise exception 'Registratie is gesloten: Moneyhub heeft al een gebruiker.'
      using errcode = 'insufficient_privilege';
  end if;
  return new;
end;
$$;

revoke execute on function public.limit_to_single_user() from public, anon, authenticated;

drop trigger if exists moneyhub_single_user on auth.users;
create trigger moneyhub_single_user
  before insert on auth.users
  for each row execute function public.limit_to_single_user();

commit;

select 'Moneyhub is klaar ✔' as resultaat;
