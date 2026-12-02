import { defineConfig } from "vitest/config";
import { kleioVersionDefine } from "./kleio-version.ts";

export default defineConfig({
  define: kleioVersionDefine(),
  test: {
    globals: true,
    include: ["test/**/*.test.ts"],
    // One limit for runner speed alone (no race): on a throttled run, four real
    // install-mini.sh runs took 41 s and 4,000 pairing-code mints 5.9 s; on
    // windows-latest, blob tests that replace files ran past 5 s. Races are
    // fixed with waits on the real condition, never with this.
    testTimeout: 60_000,
  },
});
