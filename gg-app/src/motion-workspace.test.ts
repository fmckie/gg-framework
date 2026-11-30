import { describe, expect, it, vi } from "vitest";
import type { RecentSession } from "./agent";
import {
  LEGACY_MOTION_FOLDER_NAME,
  motionWorkspacePath,
  resolveMotionWorkspace,
} from "./motion-workspace";

describe("motionWorkspacePath", () => {
  it.each([
    ["/Users/me/Projects", "/Users/me/Projects/Kleio Motion"],
    ["/Users/me/Projects/", "/Users/me/Projects/Kleio Motion"],
    ["C:\\Users\\me\\Projects", "C:\\Users\\me\\Projects\\Kleio Motion"],
    ["C:\\Users\\me\\Projects\\", "C:\\Users\\me\\Projects\\Kleio Motion"],
    ["C:/Users/me/Projects", "C:/Users/me/Projects/Kleio Motion"],
  ])("places the Motion folder inside %s", (root, expected) => {
    expect(motionWorkspacePath(root)).toBe(expected);
  });
});

describe("resolveMotionWorkspace", () => {
  const chat = { path: "/s.jsonl", title: "Intro video" } as unknown as RecentSession;
  const legacy = `/p/${LEGACY_MOTION_FOLDER_NAME}`;

  it("opens Kleio Motion when nothing older exists", async () => {
    const list = vi.fn(async () => []);
    expect(await resolveMotionWorkspace("/p", list)).toEqual({
      root: "/p/Kleio Motion",
      sessions: [],
    });
    expect(list).toHaveBeenCalledWith(legacy);
  });

  it("keeps the legacy folder while it holds the only Motion chats", async () => {
    const list = vi.fn(async (cwd: string) => (cwd === legacy ? [chat] : []));
    expect(await resolveMotionWorkspace("/p", list)).toEqual({ root: legacy, sessions: [chat] });
  });

  it("prefers Kleio Motion once it has chats of its own", async () => {
    const list = vi.fn(async () => [chat]);
    expect((await resolveMotionWorkspace("/p", list)).root).toBe("/p/Kleio Motion");
  });
});
