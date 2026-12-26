# Serviço de backup: mesma versão do Postgres do banco (pg_dump precisa ser >= a do servidor).
FROM postgres:16-alpine

# tzdata: horário do agendamento em TZ; tar (GNU): suporte a --exclude
RUN apk add --no-cache tzdata tar

COPY agendador.sh /usr/local/bin/agendador
COPY backup.sh /usr/local/bin/backup
COPY restore.sh /usr/local/bin/restore
RUN chmod +x /usr/local/bin/agendador /usr/local/bin/backup /usr/local/bin/restore

STOPSIGNAL SIGTERM
ENTRYPOINT ["/usr/local/bin/agendador"]
