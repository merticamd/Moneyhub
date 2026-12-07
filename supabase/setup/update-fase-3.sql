-- Moneyhub update: Visa-kosten + agenda-abonnement (fase 3)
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
commit;
select 'Update fase 3 klaar ✔' as resultaat;
