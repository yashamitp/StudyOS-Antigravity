#!/usr/bin/env bash
set -euo pipefail

# StudyOS PostgreSQL backup script with 14-day retention
# Usage (Docker): ./deploy/backup-postgres.sh
# Usage (Local):  DATABASE_URL=... ./deploy/backup-postgres.sh

BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT_FILE="${BACKUP_DIR}/studyos-${STAMP}.dump"

mkdir -p "${BACKUP_DIR}"

if [[ -n "${DATABASE_URL:-}" ]]; then
  pg_dump --format=custom --no-owner --no-privileges --dbname="${DATABASE_URL}" --file="${OUT_FILE}"
else
  docker compose exec -T postgres pg_dump --format=custom --no-owner --no-privileges \
    -U "${POSTGRES_USER:-studyos}" "${POSTGRES_DB:-studyos}" > "${OUT_FILE}"
fi

echo "[backup] Created ${OUT_FILE} ($(du -h "${OUT_FILE}" | cut -f1))"
find "${BACKUP_DIR}" -name 'studyos-*.dump' -type f -mtime +"${RETENTION_DAYS}" -delete
echo "[backup] Pruned backups older than ${RETENTION_DAYS} days."
