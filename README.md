# Moneyhub

Persoonlijke financiële administratie: facturen per maand, vervaldagen, herinneringen en wat er na alle facturen overblijft. Multi-user: iedere gebruiker krijgt bij registratie een eigen **huishouden**, en alle gegevens hangen aan dat huishouden.

**Stack:** Next.js 16 (App Router, TypeScript strict), Tailwind CSS 4, shadcn/ui, Supabase (Postgres, Auth, Storage, RLS), Vercel.

## Lokaal starten

```bash
npm install
cp .env.example .env.local   # vul NEXT_PUBLIC_SUPABASE_URL en NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in
npm run dev                   # http://localhost:3000
```

| Script | Wat |
| --- | --- |
| `npm run dev` | ontwikkelserver |
| `npm run build` | productie-build |
| `npm run lint` | ESLint |
| `npm test` | unit-tests (Vitest) |
| `npm run test:rls` | RLS-test: start een tijdelijke lokale Postgres, voert alle migraties uit en controleert dat gebruiker B niets ziet of wijzigt van huishouden A |
| `npm run db:shell` | dezelfde tijdelijke database, met een `psql`-prompt |
| `npm run db:types` | TypeScript-types opnieuw genereren uit je Supabase-project (eerst `npx supabase login`) |

`npm run test:rls` heeft Postgres (`initdb`, `pg_ctl`, `psql`) nodig, geen Docker. Het bestand `tests/rls/supabase-stub.sql` bootst het stukje Supabase na dat de migraties gebruiken (`auth.users`, `auth.uid()`, rollen, `storage`). Heb je Docker, dan kan de test ook tegen een volledige lokale Supabase draaien:

```bash
npx supabase start
RLS_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres npx vitest run --config vitest.rls.config.mts
```

## Snelle installatie (één gebruiker)

1. Supabase → **SQL Editor** → **New query** → plak de volledige inhoud van
   `supabase/setup/alles-in-een.sql` → **Run**. Dit maakt alle tabellen,
   beveiliging en opslag aan, en sluit registratie na het eerste account.
   (Na een wijziging aan de migraties: `npm run db:setup-sql`.)
2. Supabase → **Authentication → Users → Add user → Create new user**, met
   **Auto Confirm User** aangevinkt.

## Supabase instellen (eenmalig)

1. **Migraties toepassen.** Kies een van deze manieren:
   - Via de GitHub-integratie van Supabase: de migraties in `supabase/migrations/` worden toegepast zodra ze op `main` staan (als "deploy to production" aan staat).
   - Vanaf je computer: `npx supabase login`, dan `npx supabase link --project-ref visapgqphtusvknrnmns` en `npx supabase db push`.
   - Manueel: de bestanden in `supabase/migrations/` in volgorde plakken in de SQL-editor.
2. **Authentication → URL Configuration**
   - *Site URL*: het adres van je app op Vercel (bv. `https://moneyhub.vercel.app`)
   - *Redirect URLs*: `http://localhost:3000/**` en, voor preview-deploys, het patroon van je eigen Vercel-project (bv. `https://moneyhub-*-merticamd.vercel.app/**`). Gebruik geen algemeen `*.vercel.app`, want dan mag elke Vercel-site als doel dienen.
3. **Authentication → Emails → Templates.** Neem de inhoud over van `supabase/templates/magic_link.html` (Magic Link) en `supabase/templates/confirmation.html` (Confirm signup). Die link werkt ook als je hem in een andere browser of app opent dan waar je hem aanvroeg. De mail bevat ook een code die je in de app kan intikken. Dat is handig voor de app op je startscherm (iPhone), want die deelt geen sessie met Safari.
4. **E-mail versturen (SMTP).** De ingebouwde mailservice van Supabase verstuurt maar enkele mails per uur, en alleen naar leden van je Supabase-team. Wil je dat anderen zich kunnen registreren, stel dan bij **Authentication → Emails → SMTP Settings** een eigen SMTP-dienst in (bv. Resend, Brevo, Postmark).

## Vercel

1. Importeer de GitHub-repo in Vercel (framework: Next.js). `main` gaat naar productie, andere branches krijgen een preview-deploy.
2. Zet bij **Settings → Environment Variables** minstens:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SECRET_KEY` (pas nodig vanaf de cron-routes; nooit in de browser of in git)
   - `ANTHROPIC_API_KEY` (optioneel): facturen scannen. Zonder sleutel wordt het bestand wel bewaard, maar vul je de velden zelf in. Aanmaken op console.anthropic.com → API Keys.
3. De overige variabelen staan in `.env.example` en komen in latere fases aan bod.

## Structuur

```
app/
  (auth)/login/        inloggen met magic link of code
  (app)/               ingelogde app (overzicht, instellingen, …)
  auth/confirm/        doel van de magic link
  auth/signout/        afmelden
lib/
  supabase/            clients voor server, browser en admin + database.types.ts
  household.ts         ingelogde gebruiker + actief huishouden (cookie mh_household)
proxy.ts               ververst de sessie, stuurt niet-ingelogde bezoekers naar /login
supabase/
  migrations/          schema, RLS en storage-policies
  templates/           e-mailsjablonen
tests/rls/             RLS-test + Supabase-stub
```

## Datamodel in het kort

- Bij registratie maakt een trigger automatisch aan: `profiles`, een huishouden "Mijn huishouden" met de gebruiker als `owner`, en `reminder_settings`.
- Alle gegevenstabellen (`bills`, `recurring_bills`, `income`, `recurring_income`, `month_settings`) hangen aan `household_id`. Lezen mag als lid, schrijven als `member` of `owner`. De controle gebeurt via `is_household_member(hid, min_role)`.
- `push_subscriptions`, `reminder_settings` en `calendar_feeds` zijn persoonlijk (`user_id = auth.uid()`).
- `reminder_log` is alleen voor de server (service role).
- Bedragen zijn `numeric(12,2)`, vervaldagen `date`. `period` (YYYY-MM) wordt automatisch uit de datum berekend.
- Storage-bucket `documents` (privé, max. 10 MB), met als pad `{household_id}/{uuid}.{ext}`.
