#!/usr/bin/env bash
# VectixIA Inmora · Valida las migraciones en una instancia MySQL 8 DESCARTABLE.
# Levanta un mysqld temporal (datadir propio, puerto 3399, root sin clave, solo 127.0.0.1),
# aplica 001..012, corre las pruebas y lo apaga. No toca ninguna otra instancia ni base.
# Uso (Git Bash):  bash fase0/db/validar.sh  [carpeta_temporal]
set -euo pipefail

BIN="${MYSQL_BIN:-/c/Program Files/MySQL/MySQL Server 8.0/bin}"
DIR="$(cd "$(dirname "$0")" && pwd)"
TMP="${1:-${TMPDIR:-/tmp}/inmora-validar}"
PUERTO=3399
M() { "$BIN/mysql.exe" -h127.0.0.1 -P$PUERTO -uroot --default-character-set=utf8mb4 "$@"; }

rm -rf "$TMP"; mkdir -p "$TMP"
"$BIN/mysqld.exe" --no-defaults --initialize-insecure --datadir="$TMP/data" >/dev/null 2>&1
"$BIN/mysqld.exe" --no-defaults --datadir="$TMP/data" --port=$PUERTO --bind-address=127.0.0.1 \
  --mysqlx=OFF --log-error="$TMP/err.log" &
trap '"$BIN/mysqladmin.exe" -h127.0.0.1 -P$PUERTO -uroot shutdown >/dev/null 2>&1 || true' EXIT
for _ in $(seq 1 30); do M -e "SELECT 1" >/dev/null 2>&1 && break; sleep 1; done

M -e "CREATE DATABASE inmora_fase0 CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci"
for f in "$DIR"/migraciones/0*.sql; do
  echo "== $(basename "$f")"
  M inmora_fase0 < "$f"
done

echo "== pruebas/humo.sql"
M inmora_fase0 < "$DIR/pruebas/humo.sql"

echo "== pruebas/debe_fallar.sql (cada línea debe mostrar un error)"
esperados=$(grep -c '^-- R[0-9]' "$DIR/pruebas/debe_fallar.sql")
errores=$(M --force inmora_fase0 < "$DIR/pruebas/debe_fallar.sql" 2>&1 | tee /dev/stderr | grep -c '^ERROR' || true)
if [ "$errores" -ne "$esperados" ]; then
  echo "FALLÓ: se esperaban $esperados rechazos y hubo $errores"; exit 1
fi
echo "OK: migraciones aplicadas, humo correcto y $errores/$esperados restricciones rechazaron lo inválido."
