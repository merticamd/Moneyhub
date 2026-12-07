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
