#!/bin/sh
# Kleio PR 2 real check (laptop-first-steps-3-6-2026-11-12.md, section 5,
# "PR 2", with open question 5's Path line). Run it in Terminal ON THE SPARE
# ACCOUNT (a Standard account, e.g. kleiotest), never on Finn's own:
#
#   sh /Users/Shared/kleio-pr2-check/check.sh reset   a clean slate (once, first)
#   sh /Users/Shared/kleio-pr2-check/check.sh         checks 1-6, guided
#
# `reset` is needed on kleiotest: PR 1's uninstall kept the host's state
# (host/secure, by design), and "On this Mac" must start from none. It stops
# Kleio's jobs and moves every Kleio file on this account to the Trash, and
# removes the app's keychain items. A brand-new Standard account needs no
# reset; the check refuses to start while any of it is left.
#
# The guided part says what to do in Kleio, checks what it can from here, and
# asks what you saw. The apps come from prepare.sh on Finn's account: A is
# the signed dry-run build of feat/laptop-this-mac; B and C are A with only
# host/VERSION changed, standing in for later builds. Check 4 and 6 use the
# iOS simulator on Finn's account (switch users, keep this one logged in).
# Never sudo. The report goes to /Users/Shared/kleio-pr2-report-<user>.txt.
set -u

HERE=/Users/Shared/kleio-pr2-check
ME="$(id -un)"
REPORT="/Users/Shared/kleio-pr2-report-$ME.txt"
TEXT_FILE=/Users/Shared/kleio-pr2-pairing-text.txt
APPS="$HOME/Applications"
APP="$APPS/Kleio.app"
C="$APP/Contents"
SUPPORT="$HOME/Library/Application Support/Kleio"
ROOT="$SUPPORT/host-code"
STATE="$SUPPORT/host"
LOGS="$STATE/logs"
INSTALL_LOG="$LOGS/install.log"
APP_STATE="$HOME/.kleio"
APP_LOG="$HOME/Library/Logs/com.kleio.app/gg-app.log"
UIDN="$(id -u)"
LABELS="com.kleio.host.sidecar com.kleio.host.serve com.kleio.host.link"
KEYCHAIN_SERVICE=com.kleio.gg-app

die() { printf 'check: %s\n' "$*" >&2; exit 2; }

# Never on Finn's account, nor any admin account.
[ "$ME" != wmckie ] || die "run this on the spare account, not on wmckie."
if dsmemberutil checkmembership -U "$ME" -G admin 2>/dev/null | grep -q "is a member"; then
  die "$ME is an admin account. Run this on a Standard spare account."
fi

say() { printf '%s\n' "$*" | tee -a "$REPORT"; }
result() { # pass|fail|skip, name
  case "$1" in
    pass) say "PASS  $2" ;;
    skip) say "SKIP  $2" ;;
    *) say "FAIL  $2" ;;
  esac
}
ok() { # name, command...: PASS when the command succeeds
  name=$1
  shift
  if "$@" >/dev/null 2>&1; then result pass "$name"; else result fail "$name"; fi
}
pause() { # what to do, then wait for Return
  printf '\n>>> %s\n    Press Return when done. ' "$*"
  read -r _ </dev/tty
}
ask() { # a yes/no question about what Finn saw: PASS or FAIL, with notes
  printf '\n??? %s [y/n] ' "$1"
  read -r answer </dev/tty
  case "$answer" in
    y | Y | yes) result pass "$1 (Finn)" ;;
    *) result fail "$1 (Finn: ${answer:-no answer})" ;;
  esac
  printf '    Notes (Return for none): '
  read -r notes </dev/tty
  [ -z "$notes" ] || say "      note: $notes"
}
note() { # something to write down word for word
  printf '\n??? %s\n    > ' "$1"
  read -r text </dev/tty
  say "NOTE  $1: ${text:-(none)}"
}

# ── The app ─────────────────────────────────────────────────────────────────

app_running() { pgrep -u "$UIDN" -f "$C/MacOS/gg-app" >/dev/null 2>&1; }

wait_quit() {
  while app_running; do
    pause "Quit Kleio (Kleio > Quit Kleio, or Cmd-Q)."
  done
}

# App <letter> to ~/Applications/Kleio.app, as an install or an update would.
use_app() {
  wait_quit
  rm -rf "$APP"
  mkdir -p "$APPS"
  cp -cR "$HERE/Kleio-$1.app" "$APP" 2>/dev/null || { rm -rf "$APP"; cp -R "$HERE/Kleio-$1.app" "$APP"; }
  V="$(cat "$C/Resources/host/VERSION")"
  say "      Kleio.app is now Kleio-$1 (host $V)"
}

open_app() { open "$APP"; }

# The app's log, from line $1 on (it only grows during the check).
app_log_lines() { if [ -f "$APP_LOG" ]; then wc -l <"$APP_LOG" | tr -d ' '; else echo 0; fi; }
app_log_since() { tail -n "+$(($1 + 1))" "$APP_LOG" 2>/dev/null; }

wait_app_log() { # mark, pattern, seconds
  i=0
  while [ "$i" -lt "$3" ]; do
    app_log_since "$1" | grep -q "$2" && return 0
    i=$((i + 1))
    sleep 1
  done
  return 1
}

# ── The host ────────────────────────────────────────────────────────────────

health() { curl -s -m 2 http://127.0.0.1:8443/kleio/health; }

wait_health() {
  i=0
  while [ "$i" -lt 60 ]; do
    health | grep -q '"ok":true,"sidecar":"up"' && return 0
    i=$((i + 1))
    sleep 1
  done
  return 1
}

jobs_running() {
  for l in $LABELS; do
    launchctl print "gui/$UIDN/$l" 2>/dev/null | grep -q '^[[:blank:]]state = running$' || return 1
  done
}

current() { cat "$ROOT/current" 2>/dev/null; }

wait_current() { # version, seconds
  i=0
  while [ "$i" -lt "$2" ]; do
    [ "$(current)" = "$1" ] && return 0
    i=$((i + 1))
    sleep 1
  done
  return 1
}

plists_point_at() {
  for l in $LABELS; do
    grep -Fq "<string>$1/" "$HOME/Library/LaunchAgents/$l.plist" 2>/dev/null || return 1
  done
}

plists_name_kleio() {
  for l in $LABELS; do
    grep -A2 AssociatedBundleIdentifiers "$HOME/Library/LaunchAgents/$l.plist" 2>/dev/null |
      grep -q '<string>com.kleio.app</string>' || return 1
  done
}

cli() { KLEIO_HOST_PORT=8443 "$ROOT/$(current)/bin/ggnode" "$ROOT/$(current)/dist/cli.js" "$@"; }

# Admin devices paired over the link: the app's own pairing (init's admin has no link key).
admin_link_devices() { cli devices 2>/dev/null | grep '^✓' | grep ' \[admin\] ' | grep -c '  link '; }
plain_link_devices() { cli devices 2>/dev/null | grep '^✓' | grep -v ' \[admin\] ' | grep -c '  link '; }

# A run is holding the host awake: the engine's caffeinate, as this user (pmset's
# list is system-wide, so another account's caffeinate would count there).
holding() { pgrep -u "$UIDN" -f '^caffeinate -i -w ' >/dev/null 2>&1; }

fingerprint() {
  if [ -e "$1" ]; then ls -la "$1" 2>/dev/null | shasum -a 256 | cut -c1-16; else echo absent; fi
}

used_kb() { df -k "$HOME" | awk 'NR == 2 { print $3 }'; }

folders() { ls "$ROOT" 2>/dev/null | tr '\n' ' '; }

# A pairing ticket is JSON with this type; none may reach a log.
no_ticket_in() { ! grep -qs '"type":"kleio-pair"' "$@"; }

# ── reset ───────────────────────────────────────────────────────────────────

# Everything Kleio keeps on this account (the host's and the app's).
kleio_paths() {
  printf '%s\n' "$STATE" "$ROOT" "$APP_STATE" \
    "$HOME/Library/Application Support/com.kleio.app" \
    "$HOME/Library/Caches/com.kleio.app" \
    "$HOME/Library/WebKit/com.kleio.app" \
    "$HOME/Library/Logs/com.kleio.app" \
    "$APP" "$TEXT_FILE"
  for l in $LABELS; do printf '%s\n' "$HOME/Library/LaunchAgents/$l.plist"; done
}

# The paths above that exist, one a line.
existing_kleio_paths() {
  kleio_paths | while IFS= read -r p; do [ ! -e "$p" ] || printf '%s\n' "$p"; done
}

# The app's login-keychain items (its device token and link key), on the Mac.
keychain_items() {
  if security find-generic-password -s "$KEYCHAIN_SERVICE" >/dev/null 2>&1; then echo some; else echo none; fi
}

loaded_jobs() {
  for l in $LABELS; do
    launchctl print "gui/$UIDN/$l" >/dev/null 2>&1 && printf '%s ' "$l"
  done
}

reset() {
  if app_running; then die "quit Kleio first, then run reset again."; fi
  echo "This puts $ME's Kleio back to nothing, for PR 2's check:"
  jobs="$(loaded_jobs)"
  echo "  jobs to stop: ${jobs:-none}"
  existing_kleio_paths | while IFS= read -r p; do
    echo "  to the Trash: $p ($(du -sh "$p" 2>/dev/null | cut -f1))"
  done
  items="$(keychain_items)"
  echo "  keychain items for $KEYCHAIN_SERVICE: $items"
  if [ -z "$jobs" ] && [ -z "$(existing_kleio_paths)" ] && [ "$items" = none ]; then
    echo "Nothing to do: this account has no Kleio state."
    return 0
  fi
  echo "Not touched: ~/.gg (the engine's settings) and ~/Kleio (its projects folder)."
  printf 'Type reset to go ahead: '
  read -r yes </dev/tty
  [ "$yes" = reset ] || die "nothing changed."

  for l in $jobs; do
    launchctl bootout "gui/$UIDN/$l" 2>/dev/null && echo "stopped $l"
  done
  i=0
  while [ -n "$(loaded_jobs)" ] && [ "$i" -lt 10 ]; do
    i=$((i + 1))
    sleep 1
  done
  [ -z "$(loaded_jobs)" ] || die "these jobs won't stop: $(loaded_jobs). Nothing was moved."

  trash="$HOME/.Trash/kleio-pr2-reset-$(date +%Y%m%dT%H%M%S)"
  mkdir -p "$trash"
  existing_kleio_paths | while IFS= read -r p; do
    # Keep the folder's place in its name, so it can be put back by hand.
    dest="$trash/$(printf '%s' "${p#"$HOME"/}" | tr '/' '_')"
    mv "$p" "$dest" && echo "moved to the Trash: $p"
  done
  n=0
  while [ "$n" -lt 50 ] && security delete-generic-password -s "$KEYCHAIN_SERVICE" >/dev/null 2>&1; do
    n=$((n + 1))
  done
  echo "removed $n keychain item(s) for $KEYCHAIN_SERVICE"

  left=0
  existing_kleio_paths | sed 's/^/still there: /'
  [ -z "$(existing_kleio_paths)" ] || left=1
  [ -z "$(loaded_jobs)" ] || left=1
  [ "$(keychain_items)" = none ] || left=1
  [ "$left" = 0 ] || die "reset didn't finish (above)."
  echo "Clean. Everything moved is in $trash until you empty the Trash."
  echo "Next: sh $HERE/check.sh"
}

# ── the guided check ────────────────────────────────────────────────────────

clean_slate() {
  [ -z "$(existing_kleio_paths)" ] && [ -z "$(loaded_jobs)" ] && [ "$(keychain_items)" = none ]
}

offline_now() { ! route -n get default >/dev/null 2>&1; }

check() {
  clean_slate || die "this account still has Kleio state: run sh $HERE/check.sh reset first."
  [ -d "$HERE/Kleio-A.app" ] || die "no apps in $HERE: run prepare.sh on Finn's account first."
  : >"$REPORT"
  say "Kleio PR 2 real check, $ME (uid $UIDN), $(date -u +%FT%TZ), macOS $(sw_vers -productVersion)"
  sed 's/^/      /' "$HERE/BUILD.txt" | tee -a "$REPORT"
  if pmset -g batt | grep -q -- '-InternalBattery-'; then say "      pmset: an internal battery (a laptop)"; else say "      pmset: no internal battery"; fi
  if grep -qs '"keepAwake"[[:space:]]*:[[:space:]]*false' "$HOME/.gg/settings.json"; then
    say "      WARNING: ~/.gg/settings.json turns keepAwake off, so check 6b can't see a run"
  fi
  zprofile_before="$(fingerprint "$HOME/.zprofile")"
  localbin_before="$(fingerprint "$HOME/.local/bin")"

  say ""
  say "== 1. The picker (app A)"
  use_app A
  A="$V"
  open_app
  pause "Kleio is opening. Wait for its first screen."
  ask "It asks 'Where should Kleio live?', with 'On this Mac' chosen"
  ask "Under 'On this Mac' it says: Your iPhone can use Kleio whenever this Mac is open and awake."
  ask "There are only two choices: 'On this Mac' and 'I already have a host' (no Mac to buy, no server)"

  say ""
  say "== 5. Offline (before the real setup: a paired app no longer shows the picker)"
  pause "Turn Wi-Fi off (Control Centre). Leave it off until asked."
  if offline_now; then say "      this Mac has no route to the internet"; else say "      WARNING: this Mac still has a default route (Ethernet? a hotspot?)"; fi
  pause "In Kleio, click 'Set up Kleio on this Mac'. Wait for what it says."
  ask "It says: Kleio needs the internet once to finish setting up. Connect this Mac, then try again."
  if [ -e "$APP_STATE/link.json" ] || [ -e "$APP_STATE/remote.json" ]; then
    result fail "nothing is paired after the offline try (a pairing was saved in $APP_STATE)"
  else
    result pass "nothing is paired after the offline try (no pairing in $APP_STATE)"
  fi
  if [ -e "$ROOT/current" ]; then
    say "      the host was installed ($(current)) before it found no internet"
  else
    jobs_now="$(loaded_jobs)"
    result pass "nothing was installed offline (no host-code/current; jobs loaded: ${jobs_now:-none})"
  fi

  say ""
  say "== 2. Set up (Wi-Fi back on, Try again)"
  used_before="$(used_kb)"
  mark="$(app_log_lines)"
  pause "Turn Wi-Fi on, wait until it's connected, then click 'Try again' in Kleio. Watch the steps."
  i=0
  while [ ! -e "$APP_STATE/link.json" ] && [ "$i" -lt 240 ]; do
    i=$((i + 1))
    sleep 1
  done
  if [ -e "$APP_STATE/link.json" ]; then result pass "the app saved its pairing (after ${i}s)"; else result fail "no pairing saved within 4 minutes"; fi
  ask "It showed the steps (Install Kleio on this Mac, Start it, Connect this Mac), each marked Done in turn"
  ask "Then: 'Kleio is set up on this Mac', 'You can close this window. Your iPhone still reaches Kleio while this Mac is awake.' and 'If you close the lid, Kleio pauses until you open it again.'"
  if [ "$(current)" = "$A" ]; then result pass "host-code/current is $A"; else result fail "host-code/current is '$(current)', not $A"; fi
  ok "the jobs run from $A" plists_point_at "$ROOT/$A"
  ok "the jobs carry AssociatedBundleIdentifiers com.kleio.app" plists_name_kleio
  ok "the three jobs are running" jobs_running
  if wait_health; then result pass "health ok with the engine up"; else result fail "health not ok"; fi
  n="$(admin_link_devices)"
  if [ "$n" = 1 ]; then result pass "one admin device paired over the link (this Mac's app)"; else result fail "$n admin devices paired over the link, not 1"; fi
  cli devices 2>&1 | sed 's/^/      /' | tee -a "$REPORT"
  if grep -qs 'minted a pair offer (admin=true, for device code' "$LOGS/serve.out.log"; then result pass "the host made the code for the app's key"; else result fail "no 'pair offer ... for device code' line in serve.out.log"; fi
  paired_line="$(grep -s 'paired over the link (device code' "$LOGS/serve.out.log" | tail -1)"
  say "      ${paired_line:-no '[pair] ... paired over the link' line in serve.out.log}"
  case "$paired_line" in
    *"admin=true, allowed by nobody"* | "") result fail "the pairing doesn't name who allowed it" ;;
    *"admin=true, allowed by "*) result pass "paired as admin, allowed by the admin who made the code" ;;
    *) result fail "the pairing line isn't an admin's" ;;
  esac
  if grep -qs 'pairing waits for an admin to allow it' "$LOGS/link.out.log" "$LOGS/link.err.log"; then result fail "kleio-link-host held the pairing for an Allow"; else result pass "no Allow was asked (kleio-link-host never held the pairing)"; fi
  if grep -qs '\[admin\] .* allowed ' "$LOGS/serve.out.log"; then result fail "an admin's Allow is in serve.out.log"; else result pass "no admin's Allow in serve.out.log"; fi
  if [ -f "$APP_LOG" ]; then
    if app_log_since "$mark" | grep -q 'kleio-this-mac: the host made a pairing code'; then result pass "the app's log says the host made a code for its key"; else result fail "the app's log has no 'kleio-this-mac' line"; fi
  else
    result skip "the app's log isn't at $APP_LOG"
  fi
  if no_ticket_in "$APP_LOG" "$LOGS"/*.log; then result pass "no pairing ticket in the app's or the host's logs"; else result fail "a pairing ticket is in a log"; fi
  if [ "$(fingerprint "$HOME/.zprofile")" = "$zprofile_before" ]; then result pass "~/.zprofile unchanged ($zprofile_before)"; else result fail "~/.zprofile changed"; fi
  if [ "$(fingerprint "$HOME/.local/bin")" = "$localbin_before" ]; then result pass "~/.local/bin unchanged ($localbin_before)"; else result fail "~/.local/bin changed"; fi
  if grep -Eqs 'tailscale serve|sudo' "$INSTALL_LOG"; then result fail "the install log mentions tailscale serve or sudo"; else result pass "no tailscale serve or sudo in the install log"; fi
  used_after="$(used_kb)"
  say "      disk: df used +$((used_after - used_before)) KB across the install; du -sk host-code: $(du -sk "$ROOT" | cut -f1) KB (du counts clones in full)"

  pause "Click 'Open Kleio'. It relaunches."
  ask "Kleio relaunched into the app (Setup), not the picker"
  ask "Settings > Devices lists this Mac, as an admin device"
  ask "Setup's Always on row says this Mac is a laptop"
  note "Any password, firewall, Local Network or 'background items added' prompt or notification so far? Which, and when"
  open "x-apple.systempreferences:com.apple.LoginItems-Settings.extension" 2>/dev/null
  note "Login Items & Extensions is open (System Settings > General). How do Kleio's three jobs show under 'Allow in the Background'? (one 'Kleio' entry or several, their names and icons, the switch)"

  say ""
  say "== 3. Open question 5: the path between the app and this Mac's host"
  pause "In Kleio, open Settings > Connection and find the Path line. Wait a minute after opening if it says a relay, and look again."
  note "The Connection page's Path line, word for word (Direct ..., or a relay)"
  mine="$(cli devices 2>/dev/null | grep '^✓' | grep ' \[admin\] ' | grep '  link ' | sed 's/.*  link //')"
  say "      the host's view of the app's link connection: ${mine:-none}"

  say ""
  say "== 4. A second device, by pairing text, in the iOS simulator"
  pause "Switch to Finn's account (fast user switching; keep this one logged in). There, run: cd ~/gg-framework && pnpm --filter gg-app ios:sim. Wait until Kleio is on the simulator's pairing screen (if it's paired with a host, Forget host first). Switch back here."
  pause "In Kleio here: Settings > Devices > Pair a device, then Copy pairing text. The code lasts 5 minutes from now."
  pbpaste >"$TEXT_FILE" 2>/dev/null
  chmod 644 "$TEXT_FILE" 2>/dev/null
  if grep -q '"type":"kleio-pair"' "$TEXT_FILE" 2>/dev/null; then result pass "pairing text saved for the simulator"; else result fail "the clipboard doesn't hold Kleio pairing text"; fi
  plain_before="$(plain_link_devices)"
  pause "Switch to Finn's account. Run: pbcopy < $TEXT_FILE  then, in the simulator's Kleio, Paste pairing text and pair. Switch back here: Kleio asks you to allow the device. Check its device code matches the simulator's, then Allow."
  rm -f "$TEXT_FILE"
  i=0
  until [ "$(plain_link_devices)" -gt "$plain_before" ] || [ "$i" -ge 60 ]; do
    i=$((i + 1))
    sleep 1
  done
  if [ "$(plain_link_devices)" -gt "$plain_before" ]; then result pass "a second device paired over the link"; else result fail "no new device within a minute"; fi
  grep -s '\[admin\] .* allowed \|admin=false, allowed by' "$LOGS/serve.out.log" | tail -2 | sed 's/^/      /' | tee -a "$REPORT"
  ask "The simulator opened into Kleio, on this Mac's host"

  say ""
  say "== 6a. An update while the host is idle (app B)"
  i=0
  while holding && [ "$i" -lt 360 ]; do
    [ "$i" != 0 ] || say "      a run is holding the host awake: waiting up to 6 minutes for it to end"
    i=$((i + 1))
    sleep 1
  done
  if holding; then result fail "the host is still held awake: 6a ran with a run going"; fi
  use_app B
  B="$V"
  mark="$(app_log_lines)"
  open_app
  if wait_current "$B" 180; then result pass "the host was reinstalled: current is $B"; else result fail "current is still '$(current)' after 3 minutes"; fi
  ok "the jobs run from $B" plists_point_at "$ROOT/$B"
  ok "the three jobs are running" jobs_running
  if wait_health; then result pass "health ok with the engine up"; else result fail "health not ok"; fi
  if [ -d "$ROOT/$A" ]; then result pass "the previous copy ($A) is kept"; else result fail "the previous copy ($A) is gone"; fi
  n="$(admin_link_devices)"
  if [ "$n" = 1 ]; then result pass "devices unchanged: still one admin device over the link"; else result fail "$n admin devices over the link"; fi
  if [ -f "$APP_LOG" ]; then
    app_log_since "$mark" | grep -E 'kleio-host-update: |kleio-host-install: .* answered' | sed 's/^/      /' | tee -a "$REPORT"
  fi
  ask "Kleio opened and works (it reconnected after the host restarted)"

  say ""
  say "== 6b. An update while a run is going (app C)"
  pause "Switch to Finn's account. In the simulator's Kleio, start a new chat and send: Run \`sleep 300\` in the terminal, then reply with just the word done. Switch back here."
  i=0
  until holding || [ "$i" -ge 120 ]; do
    i=$((i + 1))
    sleep 1
  done
  if holding; then
    result pass "a run is holding the host awake"
    use_app C
    C_V="$V"
    mark="$(app_log_lines)"
    open_app
    if [ -f "$APP_LOG" ] && wait_app_log "$mark" 'kleio-host-update: Waiting' 120; then
      result pass "the app waited: $(app_log_since "$mark" | grep 'kleio-host-update: Waiting' | tail -1 | sed 's/.*kleio-host-update: //')"
    else
      sleep 30
      result skip "no 'kleio-host-update: Waiting' line seen (log: $APP_LOG)"
    fi
    if [ "$(current)" = "$B" ]; then result pass "current is still $B"; else result fail "current moved to '$(current)' during the run"; fi
    ok "the jobs still run from $B" plists_point_at "$ROOT/$B"
    if holding; then result pass "the run is still going"; else result fail "the run stopped"; fi
    pause "Wait for the simulator's chat to reply 'done' (about 5 minutes after you sent it)."
    ask "The simulator's run finished with 'done' (it wasn't cut off)"
    i=0
    while holding && [ "$i" -lt 60 ]; do
      i=$((i + 1))
      sleep 1
    done
    say "== 6c. The next launch, with the run over"
    wait_quit
    open_app
    if wait_current "$C_V" 180; then result pass "now it updates: current is $C_V"; else result fail "current is still '$(current)'"; fi
    if [ -d "$ROOT/$B" ]; then result pass "the previous copy ($B) is kept"; else result fail "the previous copy ($B) is gone"; fi
    if [ ! -e "$ROOT/$A" ]; then result pass "the older copy ($A) is deleted"; else result fail "the older copy ($A) is still there"; fi
  else
    result fail "no run took the hold within 2 minutes: 6b not run"
  fi
  say "      host-code: $(folders); current: $(current)"

  say ""
  say "Done. FAIL count: $(grep -c '^FAIL' "$REPORT"), SKIP count: $(grep -c '^SKIP' "$REPORT")"
  say "After #64 lands, run checks 2 and 3 again: sh $HERE/check.sh reset, then sh $HERE/check.sh."
}

case "${1:-}" in
  "") check ;;
  reset) reset ;;
  *)
    echo "usage: sh check.sh [reset]" >&2
    exit 2
    ;;
esac
