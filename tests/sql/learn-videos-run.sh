#!/bin/sh
# Checks who can watch Evia Learn's videos, on a fresh local Postgres (as root): sh tests/sql/learn-videos-run.sh
set -e
cd "$(dirname "$0")"
DB=evia_learn_test; S=../../services/supabase; W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
cat stub.sql live-helpers.sql > "$W/all.sql"
cat >> "$W/all.sql" <<'SQL'
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
grant usage on schema public, storage, auth to anon, authenticated; grant usage on schema private to authenticated;
grant select, insert on storage.objects to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
SQL
# learn-videos.sql twice: running it again must be safe.
cat $S/standards.sql $S/run-2026-10-05-standards-save.sql $S/standards-seed.sql $S/learn-videos.sql $S/learn-videos.sql learn-videos-test.sql >> "$W/all.sql"
chmod 755 "$W"; chmod 644 "$W/all.sql"
su postgres -c "dropdb --if-exists $DB 2>/dev/null; createdb $DB"
su postgres -c "psql -X -q -t -o /dev/null -v ON_ERROR_STOP=1 -d $DB -f $W/all.sql" > "$W/out" 2>&1 || { grep -v skipping "$W/out" | tail -5; exit 1; }
grep -o 'ok  .*' "$W/out"; echo "All $(grep -c 'ok  ' "$W/out") access checks passed."
