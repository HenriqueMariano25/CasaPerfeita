#!/bin/sh
# Backup do banco (pg_dump) e dos anexos, com remoção dos backups antigos.
# Roda sozinho pelo agendador; para rodar na hora, no terminal do container: backup
set -eu
set -o pipefail

export PGHOST=${PGHOST:-db}
export PGUSER="${POSTGRES_USER:?defina POSTGRES_USER}"
export PGPASSWORD="${POSTGRES_PASSWORD:?defina POSTGRES_PASSWORD}"
export PGDATABASE="${POSTGRES_DB:?defina POSTGRES_DB}"

DESTINO=${BACKUP_DIR:-/backups}
ANEXOS=${ANEXOS_DIR:-/uploads}
DIAS=${BACKUP_KEEP_DAYS:-30}
carimbo=$(date +%Y-%m-%d_%H%M)

mkdir -p "$DESTINO/banco" "$DESTINO/anexos"
trap 'rm -f "$DESTINO"/banco/*.tmp "$DESTINO"/anexos/*.tmp' EXIT

echo "[backup] $(date '+%d/%m/%Y %H:%M:%S') iniciando ($carimbo)"

# 1. Banco: SQL puro compactado, com DROP antes de cada objeto (restaura por cima)
banco="$DESTINO/banco/obra-$carimbo.sql.gz"
pg_dump --clean --if-exists --no-owner | gzip > "$banco.tmp"
gzip -t "$banco.tmp"
mv "$banco.tmp" "$banco"
echo "[backup] banco:   $(du -h "$banco" | cut -f1)  $banco"

# 2. Anexos (fotos e arquivos), sem a pasta de envios temporários
anexos="$DESTINO/anexos/anexos-$carimbo.tar.gz"
tar czf "$anexos.tmp" -C "$ANEXOS" --exclude=./tmp .
gzip -t "$anexos.tmp"
mv "$anexos.tmp" "$anexos"
echo "[backup] anexos:  $(du -h "$anexos" | cut -f1)  $anexos"

# 3. Remove backups com mais de N dias
removidos=$(find "$DESTINO/banco" "$DESTINO/anexos" -type f -name '*.gz' -mtime +"$DIAS" -print -delete | wc -l)
echo "[backup] concluído; $removidos arquivo(s) com mais de $DIAS dias removido(s)"
