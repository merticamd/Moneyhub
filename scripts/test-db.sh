#!/usr/bin/env bash
# Start een tijdelijke lokale Postgres, bootst de Supabase-basis na, voert alle
# migraties uit en draait de RLS-test. Geen Docker nodig.
#
# Gebruik: npm run test:rls
# Tegen een lokale Supabase (supabase start) i.p.v. deze stub:
#   RLS_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres npx vitest run --config vitest.rls.config.mts
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PG_BIN="${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
if [[ -z "${PG_BIN}" || ! -x "${PG_BIN}/initdb" ]]; then
  PG_BIN="$(dirname "$(command -v initdb)")"
fi
PORT="${PGTEST_PORT:-54329}"
DATA="$(mktemp -d)"
SOCK="$(mktemp -d)"

# initdb/pg_ctl weigeren als root te draaien; gebruik dan de postgres-gebruiker
RUN=()
if [[ "$(id -u)" == "0" ]]; then
  chown postgres "${DATA}" "${SOCK}"
  RUN=(runuser -u postgres --)
fi

cleanup() {
  "${RUN[@]}" "${PG_BIN}/pg_ctl" -D "${DATA}" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "${DATA}" "${SOCK}"
}
trap cleanup EXIT

"${RUN[@]}" "${PG_BIN}/initdb" -D "${DATA}" -U postgres -A trust >/dev/null
"${RUN[@]}" "${PG_BIN}/pg_ctl" -D "${DATA}" -o "-p ${PORT} -k ${SOCK} -c listen_addresses=127.0.0.1" -w start >/dev/null

PSQL=(psql -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -p "${PORT}" -U postgres -d postgres)

"${PSQL[@]}" -f "${ROOT}/tests/rls/supabase-stub.sql"
for f in "${ROOT}"/supabase/migrations/*.sql; do
  echo "migratie: $(basename "$f")"
  "${PSQL[@]}" -f "$f"
done

export RLS_DATABASE_URL="postgresql://postgres@127.0.0.1:${PORT}/postgres"
if [[ "${1:-}" == "--shell" ]]; then
  echo "Database draait op ${RLS_DATABASE_URL} (Ctrl+D om te stoppen)"
  "${PSQL[@]}"
else
  cd "${ROOT}"
  npx vitest run --config vitest.rls.config.mts
fi
