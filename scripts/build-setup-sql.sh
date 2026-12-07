#!/usr/bin/env bash
# Bundelt alle migraties (+ de één-gebruiker-beveiliging) in één bestand dat je
# in Supabase → SQL Editor in één keer kan plakken en uitvoeren.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${ROOT}/supabase/setup/alles-in-een.sql"
{
  echo "-- ============================================================================="
  echo "-- Moneyhub – volledige database-installatie in één keer."
  echo "-- Gebruik: Supabase → SQL Editor → New query → alles plakken → Run."
  echo "-- Voer dit maar één keer uit op een leeg project. Bij een fout wordt niets"
  echo "-- bewaard (alles zit in één transactie)."
  echo "-- Gegenereerd door scripts/build-setup-sql.sh – niet met de hand aanpassen."
  echo "-- ============================================================================="
  echo "begin;"
  for f in "${ROOT}"/supabase/migrations/*.sql; do
    echo
    echo "-- >>> $(basename "$f")"
    cat "$f"
  done
  echo
  echo "-- >>> eenmalig-alleen-ik.sql"
  cat "${ROOT}/supabase/setup/eenmalig-alleen-ik.sql"
  echo
  echo "commit;"
  echo
  echo "select 'Moneyhub is klaar ✔' as resultaat;"
} > "${OUT}"
echo "geschreven: ${OUT}"
