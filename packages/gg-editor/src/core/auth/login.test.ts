import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

let home: string;
const saved = { HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE };

beforeEach(async () => {
  home = await fs.mkdtemp(path.join(os.tmpdir(), "gg-editor-logout-test-"));
  process.env.HOME = home;
  process.env.USERPROFILE = home;
  vi.resetModules();
  vi.spyOn(process.stdout, "write").mockImplementation(() => true);
});

afterEach(async () => {
  vi.restoreAllMocks();
  process.env.HOME = saved.HOME;
  process.env.USERPROFILE = saved.USERPROFILE;
  await fs.rm(home, { recursive: true, force: true });
});

describe("runLogout", () => {
  it("logging out of everything also removes a key that was set aside as refused", async () => {
    const authFile = path.join(home, ".gg", "auth.json");
    await fs.mkdir(path.dirname(authFile), { recursive: true });
    const key = { accessToken: "k", refreshToken: "", expiresAt: Date.now() + 60_000 };
    await fs.writeFile(
      authFile,
      JSON.stringify({
        glm: key,
        "refused:deepseek": { ...key, refusedAt: 1, refusedStatus: 401 },
      }),
    );

    // Never run against a real home: the call below empties the file it finds.
    expect(os.homedir()).toBe(home);
    const { runLogout } = await import("./login.js");
    await runLogout();

    expect(JSON.parse(await fs.readFile(authFile, "utf-8"))).toEqual({});
    // The count is of the providers that were signed in, as before.
    expect(process.stdout.write).toHaveBeenCalledWith(
      expect.stringContaining("Cleared all credentials (1)"),
    );
  });
});
