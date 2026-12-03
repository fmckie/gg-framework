import fs from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthStorage, type KeyCheckResult } from "@kleio/core";
import { handleAuthRoutes } from "./auth-routes.js";
import type { SessionRouteContext } from "./route-context.js";

/**
 * The key routes against a real AuthStorage on a temp file, with the provider's
 * answer faked: what `/auth/apikey` saves must follow that answer exactly.
 */
let dir: string;
let authFile: string;
let auth: AuthStorage;
let server: http.Server;
let base: string;
let verdict: KeyCheckResult;
const checkApiKey = vi.fn(async () => verdict);
const broadcastAll = vi.fn();

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "gg-auth-routes-"));
  authFile = path.join(dir, "auth.json");
  auth = new AuthStorage(authFile);
  verdict = { verdict: "accepted" };
  checkApiKey.mockClear();
  broadcastAll.mockClear();
  const ctx = {
    auth,
    checkApiKey,
    broadcastAll,
    broadcast: vi.fn(),
  } as unknown as SessionRouteContext;
  server = http.createServer((req, res) => {
    if (!handleAuthRoutes(ctx, req, res, req.url ?? "", req.method ?? "GET")) {
      res.writeHead(404).end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterEach(async () => {
  await new Promise((resolve) => server.close(resolve));
  await fs.rm(dir, { recursive: true, force: true });
});

async function saveKey(body: Record<string, unknown>): Promise<{ status: number; json: unknown }> {
  const res = await fetch(`${base}/auth/apikey`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, json: await res.json() };
}

async function onDisk(): Promise<Record<string, Record<string, unknown>>> {
  try {
    return JSON.parse(await fs.readFile(authFile, "utf-8")) as Record<
      string,
      Record<string, unknown>
    >;
  } catch {
    return {};
  }
}

describe("POST /auth/apikey", () => {
  it("saves nothing when the provider refuses the key, and says who refused it", async () => {
    verdict = { verdict: "refused" };
    const res = await saveKey({ provider: "glm", key: "  made-up-key  " });

    expect(res.status).toBe(422);
    expect(res.json).toEqual({
      error: "Z.AI refused this key. Check you copied all of it.",
      reason: "key_refused",
    });
    expect(checkApiKey).toHaveBeenCalledWith("glm", "made-up-key", undefined);
    expect(await onDisk()).toEqual({});
    expect(await auth.hasProviderAuth("glm")).toBe(false);
    // Nothing changed, so no window is told anything did.
    expect(broadcastAll).not.toHaveBeenCalled();
  });

  it("leaves a key already on file alone when its replacement is refused", async () => {
    await saveKey({ provider: "deepseek", key: "good-key" });
    verdict = { verdict: "refused" };
    const res = await saveKey({ provider: "deepseek", key: "typo-key" });
    expect(res.status).toBe(422);
    expect((await onDisk()).deepseek?.accessToken).toBe("good-key");
  });

  it("saves a key the provider accepts, with no mark", async () => {
    const res = await saveKey({ provider: "deepseek", key: "good-key" });
    expect(res.status).toBe(200);
    expect(res.json).toEqual({ ok: true, checked: true });
    const saved = (await onDisk()).deepseek;
    expect(saved?.accessToken).toBe("good-key");
    expect(saved).not.toHaveProperty("unchecked");
    expect(broadcastAll.mock.calls.map(([type]) => type)).toEqual([
      "auth_done",
      "auth_change",
      "models_change",
    ]);
  });

  it("saves a key it couldn't ask about, marked as not checked", async () => {
    verdict = { verdict: "unknown" };
    const res = await saveKey({ provider: "sakana", key: "a-key" });
    expect(res.status).toBe(200);
    expect(res.json).toEqual({ ok: true, checked: false });
    expect((await onDisk()).sakana).toMatchObject({ accessToken: "a-key", unchecked: true });
    // Usable at once: the key has to be tried to be proved.
    expect(await auth.hasProviderAuth("sakana")).toBe(true);
  });

  it("sends a regional key to the endpoint that knew it", async () => {
    verdict = { verdict: "accepted", baseUrl: "https://token-plan-ams.xiaomimimo.com/v1" };
    await saveKey({ provider: "xiaomi", key: "tp-key", variant: "xiaomi" });
    expect(checkApiKey).toHaveBeenCalledWith("xiaomi", "tp-key", "xiaomi");
    expect((await onDisk()).xiaomi?.baseUrl).toBe("https://token-plan-ams.xiaomimimo.com/v1");

    verdict = { verdict: "accepted" };
    await saveKey({ provider: "xiaomi", key: "credits-key", variant: "xiaomi-credits" });
    expect(checkApiKey).toHaveBeenLastCalledWith("xiaomi", "credits-key", "xiaomi-credits");
    expect((await onDisk())["xiaomi-credits"]?.baseUrl).toBe("https://api.xiaomimimo.com/v1");
  });

  it("asks nobody about a request it refuses itself", async () => {
    expect((await saveKey({ provider: "anthropic", key: "x" })).status).toBe(400);
    expect((await saveKey({ provider: "glm", key: "   " })).status).toBe(400);
    expect(checkApiKey).not.toHaveBeenCalled();
  });
});
