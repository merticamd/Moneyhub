-- Moneyhub – controle en herstel van je account.
-- Veilig om meerdere keren uit te voeren. Plakken in SQL Editor → Run.

-- 1. E-mailadres als bevestigd markeren
update auth.users set email_confirmed_at = now() where email_confirmed_at is null;

-- 2. Ontbrekend profiel, huishouden, instellingen en mappen aanvullen
do $$
declare
  u record;
  hid uuid;
begin
  for u in select id, email, raw_user_meta_data from auth.users loop
    insert into public.profiles (id, display_name)
    values (u.id, coalesce(nullif(trim(u.raw_user_meta_data ->> 'display_name'), ''), split_part(u.email, '@', 1)))
    on conflict (id) do nothing;

    insert into public.reminder_settings (user_id) values (u.id) on conflict (user_id) do nothing;

    if not exists (select 1 from public.household_members m where m.user_id = u.id) then
      insert into public.households (name, created_by) values ('Mijn huishouden', u.id) returning id into hid;
      insert into public.household_members (household_id, user_id, role) values (hid, u.id, 'owner');
      perform public.create_default_folders(hid, u.id);
    end if;
  end loop;
end;
$$;

-- 3. Resultaat: stuur een screenshot hiervan
select
  u.email,
  u.email_confirmed_at is not null as bevestigd,
  u.encrypted_password is not null and u.encrypted_password <> '' as heeft_wachtwoord,
  u.last_sign_in_at as laatst_ingelogd,
  h.name as huishouden,
  (select count(*) from public.document_folders f where f.household_id = h.id) as mappen
from auth.users u
left join public.household_members m on m.user_id = u.id
left join public.households h on h.id = m.household_id
order by u.created_at;
