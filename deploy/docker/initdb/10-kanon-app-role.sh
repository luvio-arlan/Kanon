#!/bin/sh
# First-boot only (postgres image runs /docker-entrypoint-initdb.d on an empty volume):
# create the NOBYPASSRLS `kanon_app` role via the same idempotent SQL used for Neon.
set -eu
psql -v ON_ERROR_STOP=1 -v app_password="$KANON_APP_PASSWORD" \
  --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -f /kanon/rls-provision-app-role.sql
