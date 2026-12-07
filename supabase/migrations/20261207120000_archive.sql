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
