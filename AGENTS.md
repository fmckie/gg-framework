# AGENTS.md

Read `CLAUDE.md` first — it is the authoritative project context (package
boundaries, app architecture, workflows, gotchas).

## Commands

- Install: `pnpm install`
- Build all: `pnpm build` (build order matters: gg-ai → gg-agent → ggcoder)
- Typecheck: `pnpm check`
- Lint: `pnpm lint` (fix: `pnpm lint:fix`)
- Test all: `pnpm test` (single package: `pnpm --filter @kleio/coder test`)

## CI

CI lives in `.github/workflows/` and **must stay green**. `ci.yml` runs
build + typecheck + test + sidecar smoke. Every pull request runs the test and
verify jobs on Linux and Windows, and the app job on Linux, macOS and Windows.
The full test suite on macOS runs only after merge (push to `main`), daily and
on manual runs, so it **must pass locally on a Mac (`pnpm test`) before a PR
merges**. This is because of the macOS runner shortage that began on 30
November 2026; revisit it when capacity returns. The Windows leg is a blocking
gate; never make it pass with `continue-on-error` or skipped tests. Kleio releases are published from a Mac with `publish:update`; see
`.gg/commands/release.md`.

Never commit with `--no-verify`.
