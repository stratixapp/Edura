#!/usr/bin/env bash
# Rebuilds a scratch Postgres database from the Supabase stub + every migration, then runs the RLS tests.
set -euo pipefail
cd "$(dirname "$0")/../.."
pg_ctlcluster 16 main start 2>/dev/null || true; sleep 3
DB=${DB:-edura_test}
su postgres -c "dropdb --if-exists $DB; createdb $DB"
su postgres -c "psql -v ON_ERROR_STOP=1 -q -d $DB -f $PWD/supabase/tests/00_supabase_stub.sql" 2>&1 | grep -v -E "wal_level|HINT" || true
# MODE=new (default) simulates current Supabase defaults; MODE=classic simulates the older auto-grant behaviour. Both must pass.
MODE=${MODE:-new}
su postgres -c "psql -v ON_ERROR_STOP=1 -q -d $DB -f $PWD/supabase/tests/${MODE}_defaults.sql"
echo "mode: $MODE"
for f in supabase/migrations/*.sql; do
  echo "migrate $(basename $f)"
  su postgres -c "psql -v ON_ERROR_STOP=1 -q -d $DB -f $PWD/$f" 2>&1 | grep -E "ERROR|LINE" && exit 1 || true
done
python3 supabase/tests/rls_test.py
