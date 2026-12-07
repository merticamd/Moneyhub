-- Moneyhub update: Visa-kosten, agenda-abonnement en eigen categorieën
-- Plak alles in Supabase > SQL Editor en klik Run. Mag gerust opnieuw gedraaid worden.
begin;
-- =============================================================================
-- Moneyhub – Visa-kosten en agenda-abonnement (iCal)
-- =============================================================================

-- Kosten die met de Visa-kaart betaald werden (apart overzicht + totaal)
alter table public.bills add column if not exists via_visa boolean not null default false;
alter table public.recurring_bills add column if not exists via_visa boolean not null default false;

create index if not exists bills_household_visa_idx on public.bills (household_id, period) where via_visa;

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
commit;
select 'Update fase 3 klaar ✔' as resultaat;
