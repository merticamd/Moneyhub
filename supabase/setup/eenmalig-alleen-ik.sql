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
