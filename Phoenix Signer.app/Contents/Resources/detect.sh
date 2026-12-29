#!/bin/bash
set -e
shopt -s nullglob
seen=()
check_phoenix() {
  local a="$1" id executable canonical old duplicate=false
  a="${a%/}"
  [[ "$a" == *.app && -f "$a/Contents/Info.plist" ]] || return 1
  id=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$a/Contents/Info.plist" 2>/dev/null || true)
  case "$id" in com.hnc.Discord|com.hnc.DiscordPTB|com.hnc.DiscordCanary|com.hnc.DiscordDevelopment) ;; *) return 1 ;; esac
  executable=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleExecutable' "$a/Contents/Info.plist" 2>/dev/null || true)
  [[ -n "$executable" && "$executable" != */* && -x "$a/Contents/MacOS/$executable" ]] || return 1
  local helpers=("$a"/Contents/Helpers/*' Helper (Media Engine).app')
  [[ ${#helpers[@]} -gt 0 && -d "${helpers[0]}" ]] || return 1
  canonical="$(cd "$a" && pwd -P)" || return 1
  for old in "${seen[@]}"; do [[ "$canonical" != "$old" ]] || duplicate=true; done
  $duplicate && return 0
  # Do not process paths with line separators; the GUI requires individual paths.
  [[ "$canonical" != *$'\n'* && "$canonical" != *$'\r'* ]] || return 1
  seen+=("$canonical")
  printf '%s\n' "$canonical"
}
if [[ "${1:-}" == --check && $# == 2 ]]; then check_phoenix "$2"; exit $?; fi
for a in /Applications/*.app "$HOME"/Applications/*.app "$HOME"/Library/"Application Support"/discord*/phoenix-*/*.app "$HOME"/Library/"Application Support"/discord*/phoenix-*/*/*.app; do check_phoenix "$a" || true; done
# Search Spotlight across available indexed volumes, by bundle identifier rather than visible name.
QUERY='(kMDItemCFBundleIdentifier == "com.hnc.Discord" || kMDItemCFBundleIdentifier == "com.hnc.DiscordPTB" || kMDItemCFBundleIdentifier == "com.hnc.DiscordCanary" || kMDItemCFBundleIdentifier == "com.hnc.DiscordDevelopment")'
while IFS= read -r -d '' a; do check_phoenix "$a" || true; done < <(/usr/bin/mdfind -0 "$QUERY" 2>/dev/null || true)
# Freshly-extracted builds can be temporarily unindexed. Check known user folders without entering app bundles.
for folder in "$HOME/Downloads" "$HOME/Desktop" "$HOME/Documents"; do
  [[ -d "$folder" ]] || continue
  while IFS= read -r -d '' a; do check_phoenix "$a" || true; done < <(/usr/bin/find "$folder" -maxdepth 6 -type d -name '*.app' -prune -print0 2>/dev/null || true)
done
