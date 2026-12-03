/**
 * What a session does to the stored API key it ran on: a key saved without a
 * check is marked good by its first reply.
 */
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Message } from "@kleio/ai";
import type * as GgAgentModule from "@kleio/agent";
import type * as McpModule from "./mcp/index.js";
import { useFakeHome } from "../test-support/fake-home.js";

const agentLoopMock = vi.hoisted(() => vi.fn());

vi.mock("@kleio/agent", async () => {
  const actual = await vi.importActual<typeof GgAgentModule>("@kleio/agent");
  return { ...actual, agentLoop: agentLoopMock };
});

vi.mock("./mcp/index.js", async () => {
  const actual = await vi.importActual<typeof McpModule>("./mcp/index.js");
  return {
    ...actual,
    MCPClientManager: vi.fn(function MCPClientManagerMock() {
      return { connectAll: vi.fn(async () => []), dispose: vi.fn(async () => {}) };
    }),
  };
});

const usage = { inputTokens: 10, outputTokens: 5 };
const timing = { startedAt: Date.now(), completedAt: Date.now(), providerDurationMs: 1 };

let restoreHome: (() => void) | undefined;
let tmpHome: string;
let tmpProject: string;
let authFile: string;

type Stored = Record<string, Record<string, unknown>>;

async function writeAuth(data: Stored): Promise<void> {
  await fs.writeFile(authFile, JSON.stringify(data), "utf-8");
}

async function readAuth(): Promise<Stored> {
  return JSON.parse(await fs.readFile(authFile, "utf-8")) as Stored;
}

function key(over: Record<string, unknown> = {}): Record<string, unknown> {
  return { accessToken: "a-key", refreshToken: "", expiresAt: Date.now() + 3_600_000, ...over };
}

beforeEach(async () => {
  tmpHome = await fs.mkdtemp(path.join(os.tmpdir(), "agent-session-key-home-"));
  tmpProject = await fs.mkdtemp(path.join(os.tmpdir(), "agent-session-key-project-"));
  restoreHome = useFakeHome(tmpHome);
  agentLoopMock.mockReset();
  await fs.mkdir(path.join(tmpHome, ".gg"), { recursive: true });
  authFile = path.join(tmpHome, ".gg", "auth.json");
});

afterEach(async () => {
  restoreHome?.();
  await fs.rm(tmpHome, { recursive: true, force: true });
  await fs.rm(tmpProject, { recursive: true, force: true });
  vi.clearAllMocks();
});

async function makeSession(provider = "deepseek", model = "deepseek-v4-pro") {
  const { AgentSession } = await import("./agent-session.js");
  const session = new AgentSession({
    provider: provider as never,
    model,
    cwd: tmpProject,
    systemPrompt: "test system prompt",
    transient: true,
  });
  await session.initialize();
  return session;
}

/** A run in which the provider answers once. */
function replyOnce(): void {
  agentLoopMock.mockImplementation(async function* (messages: Message[]) {
    messages.push({ role: "assistant", content: "hello" });
    yield { type: "turn_end", turn: 1, stopReason: "end_turn", usage, timing };
    yield { type: "agent_done", totalTurns: 1, totalUsage: usage };
  });
}

describe("a key saved without a check", () => {
  it("is marked good by the first reply it serves, and every window is told", async () => {
    await writeAuth({ deepseek: key({ unchecked: true }) });
    const session = await makeSession();
    const confirmed: unknown[] = [];
    session.eventBus.on("key_confirmed", (d) => confirmed.push(d));
    replyOnce();

    await session.prompt("hi");

    expect(await readAuth()).toEqual({
      deepseek: expect.not.objectContaining({ unchecked: expect.anything() }),
    });
    expect((await readAuth()).deepseek?.accessToken).toBe("a-key");
    expect(confirmed).toEqual([{ provider: "deepseek" }]);

    // Later replies have nothing to clear and tell nobody.
    await session.prompt("again");
    expect(confirmed).toHaveLength(1);
    await session.dispose();
  });

  it("stays marked when the run ends without the provider answering", async () => {
    await writeAuth({ deepseek: key({ unchecked: true }) });
    const session = await makeSession();
    const confirmed: unknown[] = [];
    session.eventBus.on("key_confirmed", (d) => confirmed.push(d));
    // Stopped before any reply: no turn ended.
    agentLoopMock.mockImplementation(async function* () {
      yield { type: "agent_done", totalTurns: 0, totalUsage: usage };
    });

    await session.prompt("hi");

    expect((await readAuth()).deepseek?.unchecked).toBe(true);
    expect(confirmed).toEqual([]);
    await session.dispose();
  });

  it("leaves a key that never had the mark untouched", async () => {
    await writeAuth({ deepseek: key() });
    const before = (await fs.stat(authFile)).mtimeMs;
    const session = await makeSession();
    const confirmed: unknown[] = [];
    session.eventBus.on("key_confirmed", (d) => confirmed.push(d));
    replyOnce();

    await session.prompt("hi");

    expect(confirmed).toEqual([]);
    expect((await fs.stat(authFile)).mtimeMs).toBe(before);
    await session.dispose();
  });
});
