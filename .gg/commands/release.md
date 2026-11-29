# Release the Kleio desktop app

Do these steps in order. Stop before step 6 and wait for the user to say go.

The version is set once, by the bump in step 2. Every later name comes from it:
the What's new entry, the release branch and the tag. Never type a version or a
tag by hand.

## 0. Start from main
```
git fetch origin
git switch --detach origin/main      # clean tree, nothing uncommitted
gh release list -R fmckie/gg-framework --limit 3   # the last desktop release: kleio-v<version>
```

## 1. Changesets (the npm packages)
`pnpm changeset status` lists what is pending for the five `@kleio` packages.
They are versioned `<engine>-kleio.<n>` and are released on their own track
(a `release/<version>` PR, then a `v<version>-kleio.<n>` tag). Don't run
`pnpm changeset version` for them: it drops the `-kleio` suffix. A package release
takes them in by hand, as `8eed1428` did. For a desktop-only release, leave them
pending.

## 2. Bump gg-app
```
pnpm --filter gg-app bump patch      # or minor / major
```
This moves every version field together (package.json, tauri.conf.json,
Cargo.toml and Cargo.lock, tauri.ios.conf.json, the Xcode project and both
Info.plists). It also raises the iPhone build number (`bundleVersion`) by one.
Never edit those fields by hand. Check that the new version and build number are
higher than those of the last release (`kleio-v<version>`, step 0). Skip the bump
only if main already holds a version that has never been published.

## 3. Notes in gg-app/src/kleio-changelog.ts
Add an entry, newest first, whose `version` is exactly the bumped version. The
What's new window opens after an update only when an entry has the app's version.
Write one bullet per change users will notice, in plain words, with backticks
around names, controls, models and numbers. Leave `changelog.ts` alone: it is
upstream's and the upstream sync rewrites it.

## 4. Release PR
Make a branch `release/kleio-<version>` with the bump and the notes. Run each
check on its own and read its exit code:
```
pnpm build
pnpm check
pnpm lint
pnpm format:check
pnpm test
pnpm identity:audit
```
Push the branch and open the PR into main. CI runs
`gg-app/scripts/version-alignment.test.mjs` on every OS. It fails if any version
field disagrees, or if the version changed and the iPhone build number didn't go
up. Merge once CI is green.

## 5. Show the user, then stop
Report the version, the notes, the main commit that will be released (the
merged release PR), and the checks. Wait for the user to say go.

## 6. Tag and publish (after the user says go)
From that commit on main, with a clean tree:
```
pnpm --filter gg-app run publish:update -- --dry-run   # build, sign, verify; publishes nothing
pnpm --filter gg-app run publish:update                # publishes kleio-v<version>
```
`publish:update` reads the version from gg-app/package.json and makes the tag
`kleio-v<version>` on the pushed commit. It builds and signs the Mac app on this
Mac (Developer ID, and the updater key in ~/.tauri/kleio-updater.key), and
installed copies offer the update in their banner. The iPhone isn't updated this
way: install it with `pnpm --filter gg-app ios:device` (or Xcode).

A `v*` tag runs `.github/workflows/release.yml`, which builds only on
KenKaiii/gg-framework. It fails unless the tag is `v` plus tauri.conf.json's
version. If you ever need that tag, take it from the file:
```
git tag "v$(node -p "require('./gg-app/src-tauri/tauri.conf.json').version")"
```
