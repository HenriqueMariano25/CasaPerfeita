#!/bin/sh
# Roda o backup uma vez por dia, no horário BACKUP_TIME (HH:MM, fuso de TZ).
set -eu

BACKUP_TIME=${BACKUP_TIME:-03:00}
trap 'echo "[backup] encerrando"; exit 0' TERM INT

case "$BACKUP_TIME" in
  [0-2][0-9]:[0-5][0-9]) ;;
  *) echo "[backup] BACKUP_TIME inválido: '$BACKUP_TIME' (use HH:MM, ex.: 03:00)" >&2; exit 1 ;;
esac
alvo_h=${BACKUP_TIME%%:*}
alvo_m=${BACKUP_TIME##*:}
alvo_h=${alvo_h#0}
alvo_m=${alvo_m#0}
if [ "$alvo_h" -gt 23 ]; then
  echo "[backup] BACKUP_TIME inválido: '$BACKUP_TIME'" >&2; exit 1
fi
alvo=$(( alvo_h * 3600 + alvo_m * 60 ))

echo "[backup] agendado para todo dia às $BACKUP_TIME ($TZ), guardando ${BACKUP_KEEP_DAYS:-30} dias"

while :; do
  set -- $(date '+%H %M %S')
  atual=$(( ${1#0} * 3600 + ${2#0} * 60 + ${3#0} ))
  espera=$(( alvo - atual ))
  if [ "$espera" -le 0 ]; then
    espera=$(( espera + 86400 ))
  fi
  echo "[backup] próximo backup: $(date -d "@$(( $(date +%s) + espera ))" '+%d/%m/%Y %H:%M')"

  # sleep em segundo plano para o "docker stop" (SIGTERM) encerrar na hora
  sleep "$espera" &
  wait $!

  backup || echo "[backup] ERRO: o backup falhou, veja as mensagens acima" >&2
done
