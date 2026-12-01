import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    // `scripts/**` covers the pure helpers of the packaged Windows smoke: the
    // smoke itself only runs on Windows, but its MSI-selection and
    // PID-ownership logic is safety-critical and must be verified on every OS.
    include: ["src/**/*.test.ts", "src/**/*.test.tsx", "scripts/**/*.test.mjs"],
    // Node 25+ ships its own localStorage, which warns without a backing file
    // and shadows jsdom's. Tests use jsdom's (or stub it), so turn Node's off.
    // The flag exists since Node 22.4, CI's floor.
    execArgv: ["--no-experimental-webstorage"],
    // CSS is off in tests, so a stylesheet imported `?raw` would come back "".
    // Those imports get the file's text (kleio-phone.test.tsx reads the iPhone
    // CSS); plain CSS imports stay off.
    css: { include: [/\.css\?raw$/] },
    // Testing Library's waits get as long as a slow machine needs (test-setup.ts).
    setupFiles: ["src/test-setup.ts"],
    // One limit for runner speed alone, for tests and their hooks. The Olympus
    // floor's tests are CPU on a hand-moved clock, a ms at a time: the slowest
    // took 29 s on windows-latest and 97 s on this Mac throttled to its
    // efficiency cores at background priority (under 4 s unthrottled), and a
    // cold import of the lazy chunks took 55 s there. 120 s covers the worst we
    // could make. Waits and races are fixed in the tests, never with this.
    testTimeout: 120_000,
    hookTimeout: 120_000,
  },
});
