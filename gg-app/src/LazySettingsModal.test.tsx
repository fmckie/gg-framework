// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { SettingsModal } from "./LazySettingsModal";

const native = vi.hoisted(() => ({
  getSettings: vi.fn(async () => ({ projectsRoot: "/synthetic/projects" })),
  saveSettings: vi.fn(async () => {}),
  getPermissionsStatus: vi.fn(async () => ({ applicable: false, granted: false })),
  waitForReady: vi.fn(async () => {}),
}));
const keepAwake = vi.hoisted(() => ({
  getKeepAwake: vi.fn(async () => true),
  setKeepAwake: vi.fn(async (enabled: boolean) => enabled),
}));
vi.mock("./agent", () => ({ ...native, openPermissionsSettings: vi.fn() }));
vi.mock("./kleio/keepAwake", () => keepAwake);
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn() }));
vi.mock("./toast", () => ({ toast: vi.fn() }));

// Transform the lazy chunk up front: on Windows CI one cold import of the
// settings module took over 5 s. Warming the module cache doesn't render or
// read anything, so the test still proves settings aren't read before opening.
beforeAll(async () => {
  await import("./SettingsModal");
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("lazy settings", () => {
  it("loads only when opened, preserves saving, Escape and focus return", async () => {
    const onSaved = vi.fn();
    function Host() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button onClick={() => setOpen(true)}>Open settings</button>
          {open && <SettingsModal onClose={() => setOpen(false)} onSaved={onSaved} />}
        </>
      );
    }
    render(<Host />);
    expect(native.getSettings).not.toHaveBeenCalled();
    const trigger = screen.getByRole("button", { name: "Open settings" });
    trigger.focus();
    fireEvent.click(trigger);
    // The lazy chunk can take over a second to import under a full parallel run.
    const dialog = await screen.findByRole("dialog", { name: "Settings" });
    const input = within(dialog).getByRole("textbox");
    await waitFor(() => expect((input as HTMLInputElement).value).toBe("/synthetic/projects"));
    fireEvent.change(input, { target: { value: "/synthetic/updated" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith("/synthetic/updated"));
    expect(native.saveSettings).toHaveBeenCalledWith("/synthetic/updated");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.activeElement).toBe(trigger);
    fireEvent.click(trigger);
    await screen.findByRole("dialog", { name: "Settings" });
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("has no Power switch in Kleio, and never reads this computer's keep-awake setting", async () => {
    render(<SettingsModal onClose={() => {}} />);
    const dialog = await screen.findByRole("dialog", { name: "Settings" });
    // Loaded: the projects folder is in, and the Effects section is there.
    await waitFor(() =>
      expect((within(dialog).getByRole("textbox") as HTMLInputElement).value).toBe(
        "/synthetic/projects",
      ),
    );
    expect(within(dialog).getByText("Effects")).toBeTruthy();
    expect(within(dialog).queryByText("Power")).toBeNull();
    expect(
      within(dialog).queryByRole("checkbox", { name: "Keep computer awake while the agent works" }),
    ).toBeNull();
    expect(keepAwake.getKeepAwake).not.toHaveBeenCalled();
    expect(keepAwake.setKeepAwake).not.toHaveBeenCalled();
  });
});
