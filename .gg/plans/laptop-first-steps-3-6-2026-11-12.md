# Laptop-first onboarding: Steps 3–6 plan

Dated 2026-11-12. NEXT.md item 3. Builds on `laptop-first-build-2026-11-12.md` (sections 3–6) and
`laptop-first-build-results.md`. Plan only: no code, branches or PRs yet.

**Checked against `main` at `3f10e6b3`** (the PR #86 merge). `~/gg-framework` wasn't fetched or
changed, and its `origin/main` ref is still at `46250b12` (#85). Files were read from the local
branch `feat/laptop-wording` at `b8f13803`, whose tree (`5712bff2`) is identical to `3f10e6b3`'s.
Plan mode blocked `git fetch` and `gh`, so GitHub was read through its public API and web pages.

## 0. Checks first

- **origin/main contains PR #86.** `main` is `3f10e6b3`, #86's squash merge. GitHub's compare of
  `3f10e6b3...main` is identical.
- **Run 43220400201 isn't CI.** It's "Dependabot Updates #56" (npm_and_yarn, `@fastify/busboy`),
  at 12:42 on `46250b1`, with "Dependabot encountered an error performing the update". The same
  busboy update also failed on 2026-11-11 (#53). It's a Dependabot updater error: no test failed,
  and it isn't a runner problem.
- **CI on main:**
  - #249 (run 43218777837, PR #85's `46250b1`) passed in 15m 45s.
  - #246 (PR #84, tsup) failed because of GitHub's infrastructure: "The job was not acquired by
    Runner of type hosted even after multiple attempts" on both macOS jobs, plus "Internal server
    error".
  - #252 (run 43253467068, PR #86's `3f10e6b3`) was still running when checked:
    - The Ubuntu and Windows jobs are in progress, and every step finished so far passed.
    - `verify · macos-latest` is still waiting for a runner, under the same macOS capacity
      notice that #246 had.
  - **So main isn't confirmed green yet.** The last finished CI run on main passed.

## 1. Answers

### Open question 4: can `release.yml` build `kleio-link-host` for the Mac app? No, and it shouldn't.

- **It never runs in this fork.** Both of its jobs are gated with `if: github.repository ==
  'KenKaiii/gg-framework'` (`release.yml:37`, `:83`). `gg-app/scripts/release-workflow.test.mjs:26-34`
  enforces that, and `CLAUDE.md:17-18` requires it.
- **It doesn't build the host anyway.** It builds the framework packages (`:192-200`), stages Node
  and the sidecar (`:202-206`), signs `binaries/` and `sidecar/` only (`:236-242`), then runs
  tauri-action.
- **Kleio for the Mac actually ships from `gg-app/scripts/publish-update.mjs`, run on this Mac.**
  - It builds the coder, stages Node and the sidecar, and runs the smoke test (`:100-103`).
  - It runs `sign-nested-macos.sh` over `binaries/` and `sidecar/` (`:104-109`).
  - It runs `tauri build --bundles app` (`:112-120`) and checks the result with `codesign --verify
    --deep --strict` (`:129`).
  - It publishes the release `kleio-v<version>`, deliberately not a `v*` tag (`:14-16`).
  - The latest published release is kleio-v2.1.3, whose `Kleio.app.tar.gz` is 220 MB.
- **What Step 3 is missing, all in `publish-update.mjs` and a new staging script:**
  1. **Building `kleio-link-host` for the app:** `cargo build --release --locked --features host
     --bin kleio-link-host --target aarch64-apple-darwin --manifest-path packages/kleio-link/Cargo.toml`,
     exactly as `deploy-mini.sh:417` does today.
  2. **Building the host and its capture helper:** `pnpm --filter @kleio/host build`, then
     `build-capture.sh`, which needs Xcode (`deploy-mini.sh:413-415`).
  3. **A bundle resource for the host, on macOS only.**
     - `tauri.conf.json:24` lists only `sidecar/`.
     - A missing resource path fails the Rust build: `tauri-build-2.6.3/src/lib.rs:88-91` and
       `tauri-utils-2.9.3/src/resources.rs:190`. The Windows and Linux CI jobs don't build the
       host, so the resource can't go in the shared config.
     - Tauri merges `tauri.macos.conf.json` over `tauri.conf.json` (RFC 7396,
       `tauri-utils-2.9.3/src/config/parse.rs:166-187`). The iOS build already empties `resources`
       in `tauri.ios.conf.json`.
  4. **Signing.** `sign-nested-macos.sh` signs every Mach-O file in the folders it's given
     (`:32-43`). `publish-update.mjs` has to give it the host folder too.
     - `kleio-capture` comes out of `build-capture.sh:33` signed ad hoc, and gets re-signed with
       the Developer ID here.
     - The helper gets the same entitlements as the other nested binaries.
- **Not checked: notarization.** `publish-update.mjs` passes only the signing identity and the
  updater key (`:112-119`), and no Apple ID or API credentials. Whether this Mac's environment
  provides them wasn't checked. It matters for a first download from a browser, not for the checks
  in this plan.

### PR #64: what it means for the app pairing itself as admin

**What it is:**
- A draft, still open. Its head is `36ad6631`, with main merged in on 2026-11-11.
- 14 files change, and ADR 0005 records the decision.
- While the host's link endpoint is on a relay, it takes new connections only through the relay,
  and only from paired keys. Direct dials get no answer, and revoked or unknown keys are refused
  before the handshake.
- The app dials through the relay first. A new protocol, `kleio/standing/0`, tells a refused key
  where it stands. v5 tickets carry a `pairKey`, which the app keeps in `link.json`.
- Still open in the PR: an iPhone check of how fast home Wi-Fi goes direct.

**What it means for Step 5:**
1. **Pairing always goes through a relay, with or without #64.**
   - The pairing endpoint binds no IP socket (`packages/kleio-link/src/host/mod.rs:237-255`;
     `Door::Pairing` is "through the relay alone", `:219`).
   - So "On this Mac" needs the internet and a relay at setup, even though the app and the host
     share the Mac. Setup has to say so plainly when the Mac is offline.
2. **After #64, every new connection on the same Mac starts through the relay, then goes direct.**
   - If the Mac reaches no relay while its host is on one, the app can't open a new connection
     (ADR 0005, "Consequences").
   - With no internet at all, the host is on no relay, so direct dials still work.
3. **#64 doesn't touch approval.** It leaves `pair-offer.ts` alone. Step 5 replaces the Allow
   prompt with a key the offer already allows (section 3).
4. **Both change `gg-app/src-tauri/src/kleio/link.rs`.** #64 changes what `kleio_link_pair` saves
   (`pairKey`).
   - Decided: Steps 5–6 land first, and #64 is rebased after them.
   - Step 5 limits its `link.rs` change to one extraction, so the rebase stays small.
   - Step 5's real check is repeated after #64 lands.
5. **"Ship the app first" (#64) doesn't apply to a laptop host.** It ships inside the app
   (decision 6), so the two always update together. The mini still updates on its own.

### Open question 5: does iroh go direct between the app and the host on the same Mac?

- **Pairing: never.** It always goes through a relay (above).
- **After pairing: it should, but it's untested where it matters.**
  - Both ends use `Mode::Auto`:
    - the app always does (`packages/kleio-link/src/endpoint.rs:39-41`);
    - so does `kleio-link-host serve` without `--relay-only` (`src/bin/kleio-link-host.rs:78-82`),
      which `install-mini.sh:212-219` never passes.
  - Neither end uses address lookup or port mapping (`endpoint.rs:131-136`).
  - The only proof of a direct path on one machine is unit tests in `Mode::Loopback` with no
    relay (`forward.rs:536-540`, `endpoint.rs:254-287`).
  - The end-to-end test uses a relay-only phone (`tests/end_to_end.rs:313`).
  - Step 5's real check reads the answer from the Connection page's Path line ("Direct …" or a
    relay).
  - If the path isn't direct, the Mac's own app runs through n0's relay, which is rate limited at
    about 1 MB/s (`ConnectionPage.tsx:117`).

## 2. Decisions

These were already decided and aren't reopened: 5 (hide options 2 and 3), 6 (the host inside the
app), 7 (`install-mini.sh` with variables), 8 (redeem a self-minted code, never `admin.token`), 9
("On this Mac" is the default on a desktop Mac too) and 14 (Windows and Linux later). Never `sudo`,
and no `pmset` offer on a laptop.

Answered by Finn on 2026-11-12 while planning:
- **A.** The installed host runs from its own copy per version in Application Support, not from
  Kleio.app.
- **B.** Updating the host after an app update is built now, in PR 2. 4d requires it: "When the app
  updates, it updates the host it installed."
- **C.** Steps 5–6 land on main before #64, and #64 is rebased after.
- **D.** "On this Mac" never uses Tailscale, even if it's installed. Site previews aren't available
  on a laptop host.
- **E.** "On this Mac" installs no `kleio-host` command and doesn't edit `~/.zprofile`.

## 3. Design

**What the app bundle adds (Step 3).** A new `Kleio.app/Contents/Resources/host/` folder:
- `dist/`: `cli.js`, `chunk-*.js` and `index.js`, with no source maps or `.d.ts` files;
- `dist/bin/kleio-capture`;
- `bin/kleio-link-host`;
- `install-mini.sh`;
- `package.json` containing `{ "type": "module" }`;
- `VERSION`, as `<app version>+<commit>`.

Node (`Contents/MacOS/ggnode`) and the engine (`Resources/sidecar/`) are already in the app and
are reused, not shipped twice.

**What gets installed (Step 4).**
- **The state** stays in `~/Library/Application Support/Kleio/host`, unchanged (`src/paths.ts`).
- **The code** goes in `~/Library/Application Support/Kleio/host-code/<VERSION>/`: `dist/`,
  `sidecar/`, `bin/{kleio-link-host,ggnode}`, `install-mini.sh` and `package.json`.
  - The files are APFS clones of the app's (`cp -c`), with a plain copy as the fallback when the
    app is on another volume.
  - They're copied into `<VERSION>.partial`, then renamed, so a failed copy never leaves a
    half-built folder.
- **The record** `host-code/current` holds the version that last answered `/kleio/health`. It's
  written last, by the app.
- **Cleanup:** once `current` moves, every code folder except the current one and the one before
  it is deleted.
- **The jobs** are the mini's three LaunchAgents, `com.kleio.host.{sidecar,serve,link}`, pointing
  into `host-code/<VERSION>`.
  - In app mode they also carry `AssociatedBundleIdentifiers = com.kleio.app`
    (`tauri.conf.json:5`), so Login Items should list them under Kleio. The real check confirms
    that.
  - The ports stay 8443, 8444 and 8445. If one is taken, the health wait fails, and the app names
    the port.

**`install-mini.sh` variables (decision 7).** With none set, the mini's behaviour doesn't change,
and a test pins that.
- `KLEIO_HOST_MODE=app`:
  - It skips retiring old jobs, so there are no `sudo -n`, `pkill`, `osascript` or `pgrep` calls
    (`:65-114`, `:293`).
  - It skips Tailscale whatever `TAILSCALE_BIN` says (`:276-288`, `:328-335`).
  - It skips `install_cli` (`:302`).
  - It adds `AssociatedBundleIdentifiers` to the jobs.
  - If an existing `com.kleio.host.*` job points at a code folder outside `host-code/` (an install
    done the mini's way), it stops with a message and changes nothing.
  - `uninstall` in app mode also removes `host-code/`, and still keeps the state.
- `KLEIO_APP_CONTENTS`: the `Kleio.app/Contents` folder to copy from (app mode only).
- `KLEIO_HOST_CODE`: the code folder. It defaults to `$HOME/kleio-host`, unchanged for the mini.
- `KLEIO_NODE_BIN` already exists (`:33`). App mode points it at the copied `ggnode`.
- App mode never calls `sudo` or `pmset`.

**Rust: `gg-app/src-tauri/src/kleio/host_install.rs` (new, macOS only).**
- `kleio_this_mac_kind`:
  - It returns `laptop`, `desktop` or `unknown`.
  - It reads `/usr/bin/pmset -g batt`, with `always-on.ts:95-98`'s rule: an `-InternalBattery-N`
    line means a laptop, and a UPS's line doesn't count.
- `kleio_host_install(on_step)`:
  - It runs `/bin/sh <Resources>/host/install-mini.sh` with a cleared environment and a fixed set:
    `HOME`, a fixed `PATH`, and the variables above. Nothing the user typed reaches the command.
  - It writes the output to `<state>/logs/install.log`.
  - It waits up to 60 s for `127.0.0.1:8443/kleio/health`, then writes `current`.
  - It reports three steps: copying, starting, checking.
- `kleio_this_mac_pair` and `kleio_host_update`: PR 2, below.

**Self-pairing (Step 5, decision 8).**
1. The app makes the device key itself, as `kleio_link_pair` does (`link.rs:1242`).
2. It runs `<code>/bin/ggnode <code>/dist/cli.js pair --admin --for-key <public key> --json`. The
   CLI reads `admin.token` itself (`cli.ts:15-16`). The app never touches it.
3. The host calls `offers.offer(mint, { admin: true, forKey })`. That offer then works three ways:
   - over the link, from the named key: pairs at once, with no Allow prompt left waiting;
   - over the link, from any other key: `claimed`, and it never pairs;
   - off the link (no key): `unauthorized`.
4. The CLI prints one JSON line: `{ticket, expiresAt}`, or `{ticketError}` while the link isn't on
   a relay yet. The app retries for up to 60 s.
5. The app redeems the code with `pair_until`, using that key. The pairing body is extracted from
   `kleio_link_pair` as `pair_with_key`, with no change in behaviour.
6. The app saves the pairing and relaunches: a desktop applies a pairing by relaunching
   (`lib.rs:124-127`).

The ticket and its code are never logged.

**Updating the host (decision B, PR 2).**
- `kleio_host_update` runs once per launch, after the gate reaches the host, on a Mac only.
- It does nothing if `current` doesn't exist, which means the app never installed a host.
- It does nothing if `current` matches the app's `VERSION`.
- It waits if `GET /kleio/host` says `keepAwake: "holding"`, which means a run is in progress
  (`host-info.ts`). `install-mini.sh` restarts the sidecar and serve jobs (`:313-315`), which would
  end that run, so it tries again at the next launch.
- Otherwise it runs the installer for the new `VERSION`.

**The picker (Step 6, decisions 5 and 9).**
- **Where it shows:** in `KleioGate`'s not-paired branch, on a Mac only. The iPhone, Windows and
  Linux keep today's card, and "Finish connecting" (paired but not active) doesn't change.
- **Two options:**
  - **On this Mac**, chosen by default. On a laptop: "Your iPhone can use Kleio whenever this Mac
    is open and awake." On a desktop: "…is on and awake."
  - **I already have a host**, which opens today's `RemoteHostModal`.
  - Options 2 and 3 are hidden (decision 5).
- **Setting up:**
  - "Set up Kleio on this Mac" shows a list of steps: install, start, connect this Mac.
  - An error is shown in plain words, with "Try again".
  - Offline: "Kleio needs the internet once to finish setting up."
- **When it's done:**
  - "You can close this window. Your iPhone still reaches Kleio while this Mac is awake."
  - On a laptop, also: "If you close the lid, Kleio pauses until you open it again."
  - "Open Kleio" relaunches the app.
- **Running setup again** (for example after `~/.kleio` was deleted):
  - It reinstalls. `init` keeps the existing state (`cli.ts:176-179`).
  - It pairs again, which adds another admin device. The old one stays in Devices until someone
    removes it.

## 4. PRs

Two PRs, as the default suggests; the evidence doesn't argue otherwise.
- PR 1's Rust commands have no caller until PR 2, so PR 1's real check runs the installer script
  directly, with the same environment the Rust command builds.
- `release.yml` isn't touched in either PR.
- Neither needs a changeset: `@kleio/host` and `gg-app` are private, and no published package
  changes.

**PR 1, Steps 3 and 4: the host in the app, and its installer.**
- **New staging script:** `gg-app/scripts/stage-host.mjs`, with its test
  `gg-app/scripts/stage-host.test.mjs`.
  - On a Mac it builds the host, the capture helper and `kleio-link-host`, then stages `host/`.
  - It accepts `--link-bin <path>` and `--no-capture`, for CI.
  - On other systems it prints that it skipped and exits 0.
- **App config and scripts:**
  - `gg-app/package.json`: a new `stage:host` script, also added to `prebundle`.
  - `gg-app/src-tauri/tauri.macos.conf.json` (new): `{"bundle":{"resources":["sidecar/","host/"]}}`.
  - `gg-app/src-tauri/.gitignore`: add `/host/`.
  - `gg-app/scripts/publish-update.mjs`: run `stage:host` after `bundle:sidecar`, and add the host
    folder to the signing call (`:104-109`).
  - `gg-app/DISTRIBUTION.md`: one paragraph on the bundled host.
- **Installer:**
  - `packages/kleio-host/scripts/install-mini.sh`: the variables above.
  - `packages/kleio-host/test/install-mini.test.ts`.
  - `packages/kleio-host/README.md`: a short app-mode note.
- **Rust:**
  - `gg-app/src-tauri/src/kleio/host_install.rs` (new): `kleio_this_mac_kind` and
    `kleio_host_install`.
  - `kleio/mod.rs`: `#[cfg(target_os = "macos")] pub mod host_install;`.
  - `lib.rs`: register both commands.
- **CI:** `.github/workflows/ci.yml` gets a step in the `app` job, on macOS only and before `cargo
  test`. It stages the host with the debug `kleio-link-host` that `cargo test --features host`
  already builds, and with `--no-capture`.
- **Tests:**
  - `install-mini.test.ts`:
    - With no variables, the three plists, the Tailscale calls and the old-job retirement are
      unchanged.
    - App mode copies from a fake `Contents` into `KLEIO_HOST_CODE`, and the jobs point there,
      with `AssociatedBundleIdentifiers`.
    - App mode makes no `sudo`, `pkill`, `osascript`, `pgrep`, `tailscale` or `pmset` call (add
      `pmset` to the recording shims at `:137-139`). It creates no `~/.zprofile` and no
      `~/.local/bin`.
    - A host installed the mini's way is refused, with no `launchctl` call and nothing changed.
    - A missing `KLEIO_APP_CONTENTS` stops before any change.
    - A failed copy leaves no version folder.
    - Running it twice leaves the link job running.
    - `uninstall` removes the jobs and `host-code/`, and keeps the state.
  - `stage-host.test.mjs`:
    - The staged layout is complete, and `kleio-link-host` is executable.
    - No `.map` or `.d.ts` files are staged.
    - `VERSION` has the right format.
    - The macOS resource list contains the base list plus `host/`.
    - It fails without `kleio-link-host`.
    - Leaving out the capture helper needs `--no-capture`.
  - `host_install.rs` unit tests:
    - laptop and desktop from `include_str!` of
      `packages/kleio-host/test/fixtures/always-on/{macbook-batt,mini-batt,built-desktop-ups-batt}.txt`;
    - the install command is exactly `/bin/sh` and the script, with exactly the fixed environment;
    - the step order.
  - `deploy-mini.test.ts` and `release-workflow.test.mjs` pass unchanged.

**PR 2, Steps 5 and 6: pairing itself, the picker and updates.**
- **Host:**
  - `packages/kleio-host/src/pair-offer.ts`: the `forKey` offer option.
  - `src/host.ts`: `forKey` on `POST /kleio/pair/offer` (`:3726-3750`), validated, with a 400 for
    a bad key.
  - `src/cli.ts`: `pair --admin --for-key <key> --json`.
  - `src/link-cli.ts`: a pure helper for the JSON line.
- **Link test:** `packages/kleio-link/tests/end_to_end.rs`. A new ignored test pairs as admin
  through the real CLI with `--for-key`, with no `decide`, and checks that another key can't use
  the code. CI already runs `--ignored` on every OS.
- **Rust:**
  - `gg-app/src-tauri/src/kleio/link.rs`: extract `pair_with_key` from `kleio_link_pair`
    (`:1232-1318`).
  - `host_install.rs`: `kleio_this_mac_pair` and `kleio_host_update`.
  - `lib.rs`: register both.
- **Frontend:**
  - `gg-app/src/kleio/KleioGate.tsx`.
  - New: `WhereKleioLives.tsx`, `LazyWhereKleioLives.tsx` (shaped like `LazyRemoteHostModal.tsx`)
    and `thisMac.ts` (the invoke wrappers).
  - `kleio-theme.css`, only if the new screen needs it.
- **Tests:**
  - `pair-offer.test.ts`:
    - the named key pairs at once, as admin, and no claim is left waiting;
    - another key gets `claimed` and never pairs;
    - off the link gets `unauthorized`;
    - the code runs out at the usual time;
    - a plain offer works as before.
  - `host.test.ts`: `forKey` needs an admin token, and a bad `forKey` gets a 400.
  - `link-cli.test.ts`: the JSON line's shape.
  - `host_install.rs`:
    - the CLI's JSON is parsed (ticket, ticketError, rubbish);
    - the ticket and code never appear in log text;
    - the pure `needs_update(current, bundled, keepAwake)` covers no record, the same version, a
      run holding, and an update to do.
  - `WhereKleioLives.test.tsx` (new):
    - the order, with "On this Mac" chosen by default on both laptop and desktop;
    - the laptop and desktop lines;
    - no options 2 or 3;
    - errors and the offline message;
    - the finished lines and the relaunch.
  - `KleioGate.test.tsx`:
    - the picker shows on a Mac only, never on the iPhone;
    - "Finish connecting" is unchanged;
    - the update check runs once, on a Mac, after the host is reached.

## 5. Real checks

Everything here runs on a **spare macOS user account on this MacBook**. That account's host state
is throwaway, made during the check. Before you start:
- Finn creates a Standard user by hand in System Settings → Users & Groups (Finn's admin password;
  the agent runs no `sudo`).
- On the main account, build with `pnpm --filter gg-app run publish:update -- --dry-run`, which
  builds, signs and verifies, and publishes nothing.
  - It needs the Developer ID identity and the updater key in this Mac's keychain.
  - Without them, size and layout can use an unsigned `pnpm --filter gg-app tauri build --bundles
    app`, but the signing checks below are then skipped and reported as skipped.
- Copy `Kleio.app` to `/Users/Shared`. The spare account copies it into its own `~/Applications`.

**PR 1 (Steps 3 and 4).** On the spare account, in Terminal:
1. Run the installer with the Rust command's environment: `KLEIO_HOST_MODE=app`,
   `KLEIO_APP_CONTENTS=…/Kleio.app/Contents`, `KLEIO_HOST_CODE=…/host-code/<VERSION>`, and
   `KLEIO_NODE_BIN` set to the copied `ggnode`. Then:
   - `launchctl print gui/$(id -u)/com.kleio.host.{sidecar,serve,link}` shows each one running;
   - `curl -s http://127.0.0.1:8443/kleio/health` is ok, with the sidecar up;
   - `<code>/bin/ggnode <code>/dist/cli.js status` shows the link on a relay.
2. Nothing was asked or changed outside Kleio:
   - no password prompt, and no Tailscale serve;
   - `~/.zprofile` and `~/.local/bin` unchanged.
3. The copies are still signed: `codesign --verify --strict` passes on the copied `ggnode`,
   `kleio-link-host` and `kleio-capture`.
4. Note any firewall or Local Network prompt, and how the jobs appear in Login Items.
5. **Run it again:** the link job is left running, and `devices` lists the same devices.
6. **A new version:** build again (a new commit, so a new `VERSION`) and install. The jobs move to
   the new folder, the previous one is kept, and anything older is deleted.
7. **As if downloaded:** put a quarantine flag on the spare account's copy with `xattr -w
   com.apple.quarantine …`, then install. Note whether launchd starts the copied binaries.
8. **Log out and back in:** the jobs start again by themselves.
9. **Uninstall:** the jobs and `host-code/` are gone, and the state folder is kept.

**PR 2 (Steps 5 and 6).** On a new spare account, or the same one after uninstalling and deleting
its throwaway state:
1. Open Kleio. "On this Mac" is chosen, with the laptop line, and options 2 and 3 aren't shown.
2. Set up. The steps show, then the finished lines, then "Open Kleio" relaunches into Setup:
   - Devices lists this Mac as admin;
   - Always on says it's a laptop;
   - the host's log has no Allow prompt.
3. **Open question 5:** write down the Connection page's Path line, Direct or a relay.
4. **Pair a second device** by pasted pairing text in the iOS simulator (`gg-app/scripts/ios-sim.sh`;
   debug builds take pasted text, `link.rs:1372-1375`).
   - The real iPhone stays paired with the mini. Re-pairing it is Finn's call, not part of this
     check.
5. **Offline:** turn Wi-Fi off, then Set up. The internet message shows and nothing is half
   paired. Wi-Fi on, then Try again, works.
6. **Updates:**
   - Open a newer build while the host is idle: the host is reinstalled, and `current` names the
     new version.
   - Open another newer build while a run started from the simulator is going: the update waits.
7. **After #64 lands:** repeat checks 2 and 3.

## 6. Download size, before and after

- **Measure** on the same commit, with and without `host/`:
  - `du -sk Kleio.app`;
  - the size of `Kleio.app.tar.gz` (what the updater downloads), using `stat -f%z`;
  - `node bench/size-gate.mjs --only frontend:initial`.
- **What to expect from today's pieces:**
  - `kleio-link-host` is 14,931,968 B (the local Apple-silicon release build of 2026-11-11);
  - `packages/kleio-host/dist` is 2.2 MB with its source maps, which won't be staged;
  - so about +17 MB on disk, against the 622 MB of the local `Kleio.app`, about +2.7%.
  - The compressed difference isn't known until it's measured. The last published download was
    220 MB (2.1.3).
- **Disk after installing:** `du` counts clones in full, so use `df` before and after the install on
  the spare account for the real figure, and report both.
- **First load (Step 6):** the picker is a lazy chunk.
  - Step 0's figure (1,106,784 B, headroom 22,135 B) was taken on `e9e5426a`, before #86.
  - Measure again on `3f10e6b3` before Step 6.

## 7. Risks

- **`design/desktop-ui`:** Step 6 edits `KleioGate.tsx`. The new markup stays in new files.
- **The relay:** setup needs internet and a relay (n0's by default). After #64, so does every new
  connection on the same Mac.
- **macOS prompts:** whether a Local Network privacy or firewall prompt appears for
  `kleio-link-host`, which binds UDP on every interface in Auto mode, is unknown. The real check,
  step 4, watches for it.
- **Quarantine and notarization:** how a copied, quarantined binary behaves under launchd, and
  whether `publish-update.mjs` builds are notarized, are both unknown (section 1).
- **Waiting on runs:** the update waits only on `keepAwake: "holding"`. Step 0 confirmed every
  `/prompt` run takes the hold. Blob schedule runs weren't checked.
- **The engine runs as the user on their personal Mac,** and shares `~/.gg/settings.json` with
  Kleio Coder (results file, section 4).
- **CI on macOS:** runner shortages failed #246 and are holding #252.
- **Not checked:** whether a Kleio app that isn't paired starts a sidecar of its own on this Mac.
  `kleio/mod.rs:17` says it does, `KleioGate.tsx:1-4` says it doesn't, and nothing here changes it.

## Steps

1. Record `3f10e6b3`'s CI #252 result, and the `frontend:initial` size on `3f10e6b3`, in
   `laptop-first-build-results.md`.
2. Branch `feat/laptop-host-bundle` from `main`.
3. Add `gg-app/scripts/stage-host.mjs`, its test, the `stage:host` script, `tauri.macos.conf.json`
   and the `/host/` ignore. Run `pnpm --filter gg-app test`.
4. Stage the host and sign the host folder in `gg-app/scripts/publish-update.mjs`, and update
   `gg-app/DISTRIBUTION.md`.
5. Add the `KLEIO_HOST_MODE`, `KLEIO_APP_CONTENTS` and `KLEIO_HOST_CODE` variables to
   `install-mini.sh`, with the `install-mini.test.ts` cases from section 4. Run
   `pnpm --filter @kleio/host test`.
6. Add `host_install.rs` with `kleio_this_mac_kind` and `kleio_host_install` and their unit tests,
   and register them in `kleio/mod.rs` and `lib.rs`. Run `cargo test` in `gg-app/src-tauri`.
7. Add the macOS host-staging step to the `app` job in `.github/workflows/ci.yml`.
8. Run `pnpm check`, `pnpm lint`, `pnpm format:check` and `pnpm test`.
9. Measure the app size without and with `host/` (section 6), and record it.
10. Run PR 1's real check on the spare account (section 5), and record the results.
11. Open PR 1 on fmckie/gg-framework (`--repo fmckie/gg-framework`) with the sizes and the
    check results, and wait for Finn to merge it.
12. Branch `feat/laptop-this-mac` from `main` after PR 1 merges.
13. Add `forKey` to `pair-offer.ts` and `POST /kleio/pair/offer`, and `pair --admin --for-key
    --json` to `cli.ts`, with the tests in `pair-offer.test.ts`, `host.test.ts` and
    `link-cli.test.ts`. Run `pnpm --filter @kleio/host test`.
14. Add the ignored self-pairing test to `packages/kleio-link/tests/end_to_end.rs`, and run it with
    `--ignored`.
15. Extract `pair_with_key` from `kleio_link_pair` in `link.rs`, and add `kleio_this_mac_pair`,
    `kleio_host_update` and the `needs_update` and logging tests to `host_install.rs`. Run
    `cargo test` in `gg-app/src-tauri`.
16. Add `WhereKleioLives.tsx`, `LazyWhereKleioLives.tsx` and `thisMac.ts`, wire them into
    `KleioGate.tsx`, and add `WhereKleioLives.test.tsx` and the `KleioGate.test.tsx` cases. Run
    `pnpm --filter gg-app test`.
17. Run `pnpm --filter gg-app build` and `node bench/size-gate.mjs --only frontend:initial`, and
    confirm it stays within budget.
18. Run `pnpm check`, `pnpm lint`, `pnpm format:check` and `pnpm test`.
19. Run PR 2's real check on a fresh spare account (section 5), including the Path line for open
    question 5, and record the results.
20. Open PR 2 on fmckie/gg-framework with the check results, and note that #64 is rebased on it
    afterwards, with section 5's PR 2 checks 2 and 3 run again.

## PR 2 manual check status (parked 2026-11-18)

Run on `kleiotest` on 18 Nov with the apps `prepare.sh` built on 16 Nov from `7ea60e8f`. The
report is `/Users/Shared/kleio-pr2-report-kleiotest.txt`. `check.sh` empties it on each run, so
the 16 Nov run's report is gone.

- **Passed:** checks 1, 5, 2 and 3.
  - Path line (open question 5): Direct.
  - Login Items shows "3 items" under Allow in the Background, without naming them.
- **Devices and Always on:** in the 16 Nov run, "Devices lists this Mac" was marked FAIL by
  mistake (Finn confirmed it does). "Always on says laptop" was a real FAIL, and it's still open.
  On 18 Nov the row did say laptop, but it also showed the internal name
  `kleio-7b7e3f392639e35c`. People should only ever see "Kleio".
- **Check 4 (second device by pairing text):** the 18 Nov report marks it PASS, with a device
  named "iPhone" paired over the link (device code 796 0A9). Finn says pairing works on a real
  iPhone. In the simulator, the `navigator.onLine` gate blocked pairing; `e5898eba` fixed that,
  but the simulator wasn't checked again afterwards. Next time, run check 4 with a real iPhone,
  not the simulator.
- **Check 6 (updates):** 6a (app B, host idle) passed on 18 Nov. The host was reinstalled as
  `2.2.0+bbbbbbbb`, the previous copy was kept, devices were unchanged and the app reconnected.
  6b (app C, during a run) started but recorded nothing, so 6b and later haven't run.
- **Feedback to follow up:** the setup copy says "Mac" a lot ("On this Mac", "this Mac is open
  and awake", "Mac mini"). Future users may be on Windows or Linux. Finn suggests "this
  computer" and "your mobile device".
