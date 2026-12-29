#!/bin/bash
set -euo pipefail
umask 077
MODE=sign
if [[ "${1:-}" == --* ]]; then MODE="${1#--}"; shift; fi
APP="${1%/}"
[[ -d "$APP" && "$APP" == *.app && -f "$APP/Contents/Info.plist" ]] || { echo 'No es una aplicación válida.'; exit 2; }
APP="$(cd "$APP" && pwd -P)"
META="$APP/Contents/Info.plist"
VERSION=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$META" 2>/dev/null || true)
EXEC=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleExecutable' "$META" 2>/dev/null || true)
[[ -n "$EXEC" && "$EXEC" != */* ]] || { echo 'Ejecutable inválido.'; exit 2; }
BASE="$HOME/Library/Application Support/Phoenix Signer/Respaldos temporales"
KEY=$(printf '%s\n%s\n' "$APP" "$VERSION" | /usr/bin/shasum -a 256 | /usr/bin/awk '{print $1}')
BACKUP="$BASE/$KEY"
[[ "$KEY" =~ ^[a-f0-9]{64}$ ]] || exit 2
has_backup() { [[ -d "$BACKUP/original.app" && -f "$BACKUP/path" && "$(cat "$BACKUP/path")" == "$APP" ]]; }
target_pids() {
  /bin/ps -Aww -o uid=,pid=,command= | /usr/bin/awk -v u="$(/usr/bin/id -u)" -v p="$APP/Contents/" '
    $1 == u { pid=$2; line=$0; sub(/^[[:space:]]*[0-9]+[[:space:]]+[0-9]+[[:space:]]+/, "", line);
    if(index(line,p)==1) print pid }'
}
close_target() {
  local pids pid n
  pids=$(target_pids)
  [[ -n "$pids" ]] || return 0
  echo 'ESTADO: Cerrando la instalación seleccionada'
  for pid in $pids; do
    [[ "$pid" =~ ^[0-9]+$ ]] && /bin/kill -TERM "$pid" 2>/dev/null || true
  done
  for n in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16; do
    sleep .5
    [[ -n "$(target_pids)" ]] || return 0
  done
  echo 'ESTADO: Terminando procesos restantes de la instalación'
  pids=$(target_pids)
  for pid in $pids; do
    [[ "$pid" =~ ^[0-9]+$ ]] && /bin/kill -KILL "$pid" 2>/dev/null || true
  done
  sleep .5
  [[ -z "$(target_pids)" ]] || { echo 'La instalación seleccionada sigue activa. No se modificó nada.' >&2; return 1; }
}
discard() { has_backup && /bin/rm -rf -- "$BACKUP"; }
restore() {
  has_backup || { echo 'No existe respaldo compatible con esta versión.'; return 1; }
  close_target || return 1
  echo 'ESTADO: Restaurando respaldo anterior'
  local stage
  stage=$(/usr/bin/mktemp -d "$(dirname "$APP")/.phoenix-restore.XXXXXX") || return 1
  if ! /usr/bin/ditto "$BACKUP/original.app" "$stage/restored.app"; then /bin/rm -rf -- "$stage"; return 1; fi
  if ! /bin/mv "$APP" "$stage/current.app"; then /bin/rm -rf -- "$stage"; return 1; fi
  if ! /bin/mv "$stage/restored.app" "$APP"; then
    if /bin/mv "$stage/current.app" "$APP"; then /bin/rm -rf -- "$stage"; else echo "Recuperación manual: $stage/current.app"; fi
    return 1
  fi
  /bin/rm -rf -- "$stage"
  discard
  echo 'RESULTADO: Estado anterior restaurado. Respaldo eliminado.'
}
case "$MODE" in
has-backup) if has_backup; then echo yes; else echo no; fi; exit 0 ;;
discard) has_backup || { echo 'No hay respaldo pendiente.'; exit 0; }; discard; echo 'Respaldo temporal eliminado.'; exit 0 ;;
restore) restore; exit $? ;;
sign) ;;
*) echo 'Operación desconocida.'; exit 2 ;;
esac
echo 'ESTADO: Comprobando la firma existente'
if /usr/bin/codesign --verify --deep --strict "$APP" 2>/dev/null; then
  echo 'RESULTADO: Firma válida. No se modificó nada.'
  exit 0
fi
close_target
[[ -w "$APP/Contents" && -w "$(dirname "$APP")" ]] || { echo 'Sin permiso de escritura. No se modificó nada.'; exit 1; }
if has_backup; then echo 'Hay un respaldo pendiente. Confirmá o revertí el intento anterior.'; exit 1; fi
[[ ! -e "$BACKUP" ]] || { echo 'Hay un respaldo incompleto; no se modifica la aplicación.'; exit 1; }
echo 'ESTADO: Guardando respaldo temporal'
mkdir -p "$BASE"
STAGING=$(/usr/bin/mktemp -d "$BASE/.backup.XXXXXX")
if ! /usr/bin/ditto "$APP" "$STAGING/original.app"; then /bin/rm -rf -- "$STAGING"; echo 'No se pudo crear el respaldo. Firma sin cambios.'; exit 1; fi
printf '%s\n' "$APP" > "$STAGING/path"
printf '%s\n' "$VERSION" > "$STAGING/version"
if ! /bin/mv "$STAGING" "$BACKUP"; then /bin/rm -rf -- "$STAGING"; echo 'No se pudo guardar respaldo.'; exit 1; fi
echo 'ESTADO: Aplicando firma ad hoc local'
if /usr/bin/codesign --force --sign - "$APP"; then
  echo 'ESTADO: Verificando todos los componentes'
  if /usr/bin/codesign --verify --deep --strict --verbose=4 "$APP"; then
    echo 'RESULTADO: Firma local verificada. Esperando prueba de apertura.'
    exit 0
  fi
fi
echo 'Firma o verificación fallida. Revirtiendo los cambios.'
if ! restore; then echo "No se pudo restaurar automáticamente; respaldo conservado en $BACKUP"; fi
exit 1
