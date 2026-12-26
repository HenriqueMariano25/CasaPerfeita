#!/bin/sh
# Restaura um backup feito pelo serviço de backup.
#
#   restore                                   lista os backups disponíveis
#   restore 2026-12-26_0300                   mostra o que seria restaurado (não altera nada)
#   restore 2026-12-26_0300 --confirmar       restaura banco e anexos
#   restore 2026-12-26_0300 --confirmar --so-banco
#   restore 2026-12-26_0300 --confirmar --so-anexos
#
# O banco é SOBRESCRITO pelo conteúdo do backup. Depois, reinicie o serviço "app".
set -eu
set -o pipefail

export PGHOST=${PGHOST:-db}
export PGUSER="${POSTGRES_USER:?defina POSTGRES_USER}"
export PGPASSWORD="${POSTGRES_PASSWORD:?defina POSTGRES_PASSWORD}"
export PGDATABASE="${POSTGRES_DB:?defina POSTGRES_DB}"

DESTINO=${BACKUP_DIR:-/backups}
ANEXOS=${ANEXOS_DIR:-/uploads}
# Dono dos anexos: usuário "node" da imagem da aplicação
DONO_ANEXOS=${DONO_ANEXOS:-1000:1000}

if [ $# -eq 0 ]; then
  echo "Backups do banco:"
  ls -1t "$DESTINO/banco" 2>/dev/null | sed 's/^obra-\(.*\)\.sql\.gz$/  \1/' || true
  echo "Backups dos anexos:"
  ls -1t "$DESTINO/anexos" 2>/dev/null | sed 's/^anexos-\(.*\)\.tar\.gz$/  \1/' || true
  echo
  echo "Uso: restore <AAAA-MM-DD_HHMM> --confirmar [--so-banco | --so-anexos]"
  exit 0
fi

carimbo=$1; shift
confirmar=nao; banco_sim=sim; anexos_sim=sim
for arg in "$@"; do
  case "$arg" in
    --confirmar) confirmar=sim ;;
    --so-banco) anexos_sim=nao ;;
    --so-anexos) banco_sim=nao ;;
    *) echo "Opção desconhecida: $arg" >&2; exit 1 ;;
  esac
done

banco="$DESTINO/banco/obra-$carimbo.sql.gz"
anexos="$DESTINO/anexos/anexos-$carimbo.tar.gz"
if [ "$banco_sim" = sim ] && [ ! -f "$banco" ]; then echo "Não encontrado: $banco" >&2; exit 1; fi
if [ "$anexos_sim" = sim ] && [ ! -f "$anexos" ]; then echo "Não encontrado: $anexos" >&2; exit 1; fi

if [ "$confirmar" != sim ]; then
  echo "Seria restaurado:"
  [ "$banco_sim" = sim ] && echo "  banco  <- $banco (SOBRESCREVE o banco atual)"
  [ "$anexos_sim" = sim ] && echo "  anexos <- $anexos (adiciona/substitui arquivos)"
  echo
  echo "Para executar, repita o comando com --confirmar"
  exit 0
fi

if [ "$banco_sim" = sim ]; then
  echo "[restore] restaurando o banco de $banco ..."
  gunzip -c "$banco" | psql -q -v ON_ERROR_STOP=1 --single-transaction > /dev/null
  echo "[restore] banco restaurado"
fi

if [ "$anexos_sim" = sim ]; then
  echo "[restore] restaurando os anexos de $anexos ..."
  tar xzf "$anexos" -C "$ANEXOS"
  chown -R "$DONO_ANEXOS" "$ANEXOS"
  echo "[restore] anexos restaurados"
fi

echo "[restore] concluído. Reinicie o serviço \"app\" (no Coolify: Restart)."
