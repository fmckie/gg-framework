<p align="center">
  <img src="gg-app/src-tauri/icons/kleio/icon.png" alt="Kleio app icon" width="128">
</p>

<h1 align="center">Kleio</h1>

<p align="center">
  <img src="docs/screenshots/kleio-home.png" alt="Kleio for Mac's Home screen, connected to a host: Chat, Code, Motion, Goals, Specialists and Voice agent">
</p>

<p align="center">
  <strong>Talk to your work: chat, code and specialists in one app.</strong>
</p>

<p align="center">
  <a href="https://github.com/fmckie/kleio/releases/latest"><img src="https://img.shields.io/github/v/release/fmckie/kleio?display_name=release&style=for-the-badge&label=Download" alt="Latest Kleio release"></a>
  <a href="https://github.com/fmckie/kleio/releases/latest"><img src="https://img.shields.io/badge/Mac-Apple%20silicon-000000?style=for-the-badge&logo=apple&logoColor=white" alt="For Apple silicon Macs"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg?style=for-the-badge" alt="MIT License"></a>
  <a href="https://www.npmjs.com/package/@kleio/coder"><img src="https://img.shields.io/npm/v/@kleio/coder?style=for-the-badge&label=Kleio%20Coder" alt="Kleio Coder on npm"></a>
</p>

Kleio is one place to talk to an AI, hand it coding work and keep track of what it's
doing. It runs on a Mac you leave on, your **host**, and you use it from Kleio for Mac
and Kleio for iPhone. Close the laptop and the work carries on; open either app later
and Kleio tells you what finished, what failed and what needs you.

## What you can do

- **Chat** with the AI model you connect, with memories Kleio keeps about you when Brain
  is set up.
- **Code** in your project folders on the host. A coding session reads, writes and runs
  commands there, and stops destructive git commands and catastrophic shell commands.
- **Goals:** give Kleio a long-running objective. It briefs you, asks for what it needs
  and runs its own team of workers, then shows how each stretch of work ended and what
  was checked.
- **Motion:** make videos with an agent, with skills for brand kits and video checks.
- **Talk to it.** Press ⌘⇧B and ask what's happening. Kleio briefs you on what needs
  you, shows reports and documents while you talk, and writes prompts that it sends only
  once you say yes.
- **Specialists:** helpers with one job each, which can run on a schedule, and group
  chats that bring several of them together.
- **Open files where they appear:** PDFs, Markdown, text, CSV files and pictures open in
  a viewer inside Kleio.
- **Dictate** instead of typing, with a speech model that runs on your host.

## How it fits together

```text
Kleio for Mac ──┐
                ├── Kleio's link (end-to-end, through a relay or direct) ──▶ your host
Kleio for iPhone┘                                                           (a Mac that stays on)
```

Your conversations, coding sessions and goals live on the host. Each Mac or iPhone you
pair connects to it over Kleio's link, and a new device waits for your Allow before it
pairs.
Tailscale is optional.

## Get started

1. **Set up your host.** It needs an Apple silicon Mac that stays on, such as a Mac mini.
   The host is built from this repository: follow
   [Install on the mini](packages/kleio-host/README.md#install-on-the-mini).
2. **Install Kleio for Mac.** Download the `.dmg` from the
   [latest release](https://github.com/fmckie/kleio/releases/latest), open it and drag
   Kleio to Applications. It runs on Apple silicon Macs (M1 or later) and is notarized by
   Apple.
3. **Pair.** On the host, run `kleio-host pair`. In Kleio, choose **Pair with your host**
   and paste the pairing text it printed. `kleio-host pair` then asks you to allow the
   new device ([more on pairing](packages/kleio-host/README.md#pair-a-device)).
4. **Finish setup.** **Settings → Setup** is a checklist: add your keys and download the
   dictation model.

Kleio for Mac updates itself: a new version shows up in a banner at the bottom of the app.

### Kleio for iPhone

Kleio for iPhone isn't on the App Store or TestFlight. It's built from this repository
and installed on your phone with Xcode, and needs iOS 18 or later. With the phone
connected and unlocked, run `DEVICE=<udid> pnpm --filter gg-app ios:device`. The Xcode
project is signed with Kleio's Apple developer team, so set your own team first. To
pair, scan the QR code that `kleio-host pair` shows.

### What runs where

| Part             | Runs on                                                 |
| ---------------- | ------------------------------------------------------- |
| Kleio for Mac    | Apple silicon Macs. No Intel, Windows or Linux release. |
| Kleio for iPhone | iOS 18 or later, installed from Xcode.                  |
| The host         | Apple silicon Macs. Other systems are untested.         |

## Command-line tools

Kleio's engine is also published on npm, for the terminal or your own apps:

| Package                                                          | What it does                                         | README                                           |
| ---------------------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------ |
| [`@kleio/ai`](https://www.npmjs.com/package/@kleio/ai)           | One streaming API across AI providers                | [packages/gg-ai](packages/gg-ai/README.md)       |
| [`@kleio/agent`](https://www.npmjs.com/package/@kleio/agent)     | Agent loop with multi-turn tool execution            | [packages/gg-agent](packages/gg-agent/README.md) |
| [`@kleio/coder`](https://www.npmjs.com/package/@kleio/coder)     | Kleio Coder, a coding agent for the terminal         | [packages/ggcoder](packages/ggcoder/README.md)   |
| [`@kleio/manager`](https://www.npmjs.com/package/@kleio/manager) | Kleio Manager, which drives many Kleio Coder workers | [packages/gg-boss](packages/gg-boss/README.md)   |

```bash
npm i @kleio/ai           # streaming only
npm i @kleio/agent        # streaming and the agent loop
npm i -g @kleio/coder     # the kleio-coder command
npm i -g @kleio/manager   # the kleio-manager command
```

The older `ggcoder` and `ggboss` commands still work as aliases for existing scripts.
They run the same programs and use the same `~/.gg` state as `kleio-coder` and
`kleio-manager`.

## Build from source

You need Node.js 22, pnpm 10 and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/).

```bash
git clone https://github.com/fmckie/kleio.git
cd kleio
pnpm install
pnpm --filter @kleio/coder build   # build the sidecar first
cd gg-app && pnpm tauri dev
```

A debug build can use a host on the same Mac: see
[Develop against a local host](packages/kleio-host/README.md#develop-against-a-local-host).

```bash
pnpm build      # build all packages (gg-ai → gg-agent + gg-core → ggcoder)
pnpm check      # typecheck
pnpm test       # vitest
pnpm lint
```

How Kleio for Mac is signed, notarized and released is in
[gg-app/DISTRIBUTION.md](gg-app/DISTRIBUTION.md).

## Engine and versions

Kleio for Mac is versioned on its own (see the
[latest release](https://github.com/fmckie/kleio/releases/latest)). The five npm
engine packages (`@kleio/ai`, `@kleio/agent`, `@kleio/core`, `@kleio/coder` and
`@kleio/manager`) share one version, `<engine>-kleio.<n>`, currently
**5.66.2-kleio.1**: upstream engine **5.66.2**
(`3f2bb6bc716198dc223365520374363a56bff051`) plus selected later fixes.

## Credits and licence

Kleio started as a fork of Ken Kai's
[gg-framework](https://github.com/KenKaiii/gg-framework). Where it came from, what it
took and its licence boundary are in [UPSTREAM.md](UPSTREAM.md).

Kleio is MIT licensed. [LICENSE](LICENSE) keeps the original copyright notice alongside
Kleio's.

- [Source](https://github.com/fmckie/kleio)
- [Report a bug](https://github.com/fmckie/kleio/issues)
