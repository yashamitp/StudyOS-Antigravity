#!/usr/bin/env bash
set -euo pipefail

# StudyOS full backup + restore rehearsal into an isolated verification database.
# Never touches the live database; proves backups are genuinely restorable.

DUMP_FILE="${1:?Usage: ./deploy/restore-rehearsal.sh <path-to-dump-file>}"
PG_BIN_DIR="${PG_BIN_DIR:-}"
PG_RESTORE="${PG_BIN_DIR:+${PG_BIN_DIR}/}pg_restore"
PSQL="${PG_BIN_DIR:+${PG_BIN_DIR}/}psql"
VERIFY_DB="${VERIFY_DB:-studyos_restore_verify}"
ADMIN_URL="${ADMIN_DATABASE_URL:-postgresql://postgres:postgres@127.0.0.1:5432/postgres}"
TARGET_URL="${VERIFY_DATABASE_URL:-postgresql://postgres:postgres@127.0.0.1:5432/${VERIFY_DB}}"

echo "[rehearsal] Recreating isolated verification database '${VERIFY_DB}'..."
"${PSQL}" "${ADMIN_URL}" -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS \"${VERIFY_DB}\";"
"${PSQL}" "${ADMIN_URL}" -v ON_ERROR_STOP=1 -c "CREATE DATABASE \"${VERIFY_DB}\";"

echo "[rehearsal] Restoring ${DUMP_FILE} into '${VERIFY_DB}'..."
"${PG_RESTORE}" --no-owner --no-privileges --dbname="${TARGET_URL}" "${DUMP_FILE}"

echo "[rehearsal] Verifying restored table row counts..."
"${PSQL}" "${TARGET_URL}" -v ON_ERROR_STOP=1 -c "
  SELECT 'users' AS table_name, count(*) AS rows FROM \"user\"
  UNION ALL SELECT 'tasks', count(*) FROM \"Task\"
  UNION ALL SELECT 'occurrences', count(*) FROM \"ScheduledOccurrence\"
  UNION ALL SELECT 'activity_events', count(*) FROM \"ActivityEvent\"
  UNION ALL SELECT 'roadmaps', count(*) FROM \"Roadmap\";
"

echo "[rehearsal] Cleaning up verification database '${VERIFY_DB}'..."
"${PSQL}" "${ADMIN_URL}" -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS \"${VERIFY_DB}\";"
echo "[rehearsal] Restore rehearsal PASSED."
