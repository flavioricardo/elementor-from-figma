#!/usr/bin/env bash
# WP-CLI for a LocalWP site, using Local's bundled PHP + wp-cli and the site's
# own DB port/socket. System PHP usually lacks mysqli or can't reach Local's DB.
#
# Usage: localwp-wp.sh <site-name|site-id|domain> <wp args...>
#   localwp-wp.sh mysite option get siteurl
#   localwp-wp.sh mysite eval-file scripts/elementor-flush.php all
# The site must be running in Local (DB up). Works on Windows (Git Bash),
# macOS and Linux. Needs jq.
set -euo pipefail

site="${1:?usage: localwp-wp.sh <site> <wp args...>}"; shift

case "$(uname -s)" in
  MINGW*|MSYS*|CYGWIN*)
    data="$APPDATA/Local"; plat=win64; php_exe=php.exe
    app="$LOCALAPPDATA/Programs/Local/resources/extraResources" ;;
  Darwin)
    data="$HOME/Library/Application Support/Local"; php_exe=php
    plat=darwin; [ "$(uname -m)" = arm64 ] && plat=darwin-arm64
    app="/Applications/Local.app/Contents/Resources/extraResources" ;;
  *)
    data="$HOME/.config/Local"; plat=linux; php_exe=php
    app="/opt/Local/resources/extraResources" ;;
esac

sites="$data/sites.json"
[ -f "$sites" ] || { echo "sites.json not found: $sites" >&2; exit 1; }

row=$(jq -r --arg s "$site" '
  to_entries[] | select(.key==$s or .value.name==$s or .value.domain==$s)
  | [.key, .value.path, .value.services.php.version,
     ((.value.services.mysql // .value.services.mariadb).ports.MYSQL[0] // "")]
  | @tsv' "$sites" | head -1)
[ -n "$row" ] || { echo "site '$site' not in $sites" >&2; exit 1; }
IFS=$'\t' read -r id path phpver port <<<"$row"

case "$path" in "~"*) path="$HOME${path#\~}" ;; esac
phpdir=$(ls -d "$data/lightning-services/php-$phpver"+* 2>/dev/null | tail -1 || true)
bin="$phpdir/bin/$plat"
[ -x "$bin/$php_exe" ] || [ -x "$bin/bin/$php_exe" ] || { echo "PHP $phpver not found under $phpdir/bin/$plat" >&2; exit 1; }
[ -x "$bin/$php_exe" ] && php="$bin/$php_exe" || php="$bin/bin/$php_exe"

phar="$app/bin/wp-cli/wp-cli.phar"
[ -f "$phar" ] || phar=$(command -v wp) || { echo "wp-cli.phar not found" >&2; exit 1; }

ini=(-c "$data/run/$id/conf/php/php.ini")
sock="$data/run/$id/mysql/mysqld.sock"
if [ "$plat" = win64 ]; then
  # Windows: Local's MySQL listens on a per-site TCP port, DB_HOST is 'localhost'.
  ini+=(-d "mysqli.default_port=$port" -d "pdo_mysql.default_port=$port")
  # php_imagick.dll dependencies. The colon of "C:" would split a PATH entry.
  dlls=$(cygpath -u "$bin"); export PATH="$dlls:$dlls/ImageMagick:$PATH"
else
  [ "$plat" = linux ] && export LD_LIBRARY_PATH="$bin/shared-libs:$bin/lib"
  ini+=(-d "mysqli.default_socket=$sock" -d "pdo_mysql.default_socket=$sock")
fi

args=("$@"); public="$path/app/public"
if [ "$plat" = win64 ]; then
  # Git Bash rewrites every argument that starts with "/" for a Windows program:
  # `search-replace <old> /wp-content` would write C:/Program Files/Git/wp-content
  # to the database. Turn that off and convert only real file paths.
  export MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL='*'
  winpath() {
    case "$1" in /*) ;; *) printf '%s' "$1"; return ;; esac
    local parent; parent=$(dirname -- "$1")
    if [ -f "$1" ] || { [ "$parent" != / ] && [ -d "$parent" ]; }; then cygpath -m -- "$1"; else printf '%s' "$1"; fi
  }
  phar=$(winpath "$phar"); public=$(winpath "$public")
  for i in "${!args[@]}"; do
    case "${args[i]}" in
      --*=/*) args[i]="${args[i]%%=*}=$(winpath "${args[i]#*=}")" ;;
      /*) args[i]=$(winpath "${args[i]}") ;;
    esac
  done
fi

exec "$php" "${ini[@]}" "$phar" --path="$public" ${args[@]+"${args[@]}"}
