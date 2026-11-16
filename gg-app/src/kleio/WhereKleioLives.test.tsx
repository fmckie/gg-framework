// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { invoke } from "@tauri-apps/api/core";
import { relaunch } from "@tauri-apps/plugin-process";
import { WhereKleioLives } from "./WhereKleioLives";
import { OFFLINE, type InstallStep, type MacKind } from "./thisMac";

vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(),
  // The real one needs the Tauri bridge. This keeps its handler, for a test to call.
  Channel: class {
    onmessage: (message: unknown) => void;
    constructor(onmessage: (message: unknown) => void = () => {}) {
      this.onmessage = onmessage;
    }
  },
}));
vi.mock("@tauri-apps/plugin-process", () => ({ relaunch: vi.fn(async () => undefined) }));
const invokeMock = vi.mocked(invoke);

const LAPTOP_LINE = "Your iPhone can use Kleio whenever this Mac is open and awake.";
const DESKTOP_LINE = "Your iPhone can use Kleio whenever this Mac is on and awake.";
const LID_LINE = "If you close the lid, Kleio pauses until you open it again.";

type Tell = (step: InstallStep) => void;

/**
 * Answers as the app does: the kind of Mac, then the install (which tells
 * each step through its channel) and the pairing, as the test says.
 */
function answer(
  kind: MacKind,
  install: (tell: Tell) => Promise<unknown> = async (tell) => {
    tell("copying");
    tell("starting");
    tell("checking");
    return { version: "2.2.0+abc" };
  },
  pair: () => Promise<unknown> = async () => ({ host: "this-mac", admin: true }),
): void {
  invokeMock.mockImplementation(async (cmd: string, args?: unknown) => {
    if (cmd === "kleio_this_mac_kind") return kind;
    if (cmd === "kleio_host_install") {
      const channel = (args as { onStep: { onmessage: Tell } }).onStep;
      return install((step) => channel.onmessage(step));
    }
    if (cmd === "kleio_this_mac_pair") return pair();
    throw new Error(`unexpected ${cmd}`);
  });
}

const calls = (cmd: string): number => invokeMock.mock.calls.filter(([c]) => c === cmd).length;

function online(on: boolean): void {
  Object.defineProperty(navigator, "onLine", { configurable: true, get: () => on });
}

/** Each step's words and its mark, in order. */
function steps(): string[] {
  return within(screen.getByRole("list"))
    .getAllByRole("listitem")
    .map((li) => li.textContent ?? "");
}

afterEach(() => {
  cleanup();
  invokeMock.mockReset();
  vi.mocked(relaunch).mockClear();
  online(true);
});

describe("WhereKleioLives", () => {
  for (const kind of ["laptop", "desktop"] as const) {
    it(`offers this Mac first and chosen, then a host you already have, and nothing else (${kind})`, async () => {
      answer(kind);
      render(<WhereKleioLives onAlreadyHaveHost={() => {}} />);
      expect(screen.getByRole("heading", { name: "Where should Kleio live?" })).toBeDefined();
      const choices = within(screen.getByRole("group", { name: "Where should Kleio live?" }))
        .getAllByRole("radio")
        .map((r) => [
          r.closest("label")?.querySelector(".kleio-where-option-title")?.textContent,
          (r as HTMLInputElement).checked,
        ]);
      expect(choices).toEqual([
        ["On this Mac", true],
        ["I already have a host", false],
      ]);
      expect(screen.queryByText(/buy|server|cloud/i)).toBeNull();
      expect(screen.getByRole("button", { name: "Set up Kleio on this Mac" })).toBeDefined();
      await screen.findByText(kind === "laptop" ? LAPTOP_LINE : DESKTOP_LINE);
    });
  }

  it("says a laptop needs to be open, and a desktop or a Mac it can't tell on", async () => {
    answer("laptop");
    render(<WhereKleioLives onAlreadyHaveHost={() => {}} />);
    expect(await screen.findByText(LAPTOP_LINE)).toBeDefined();
    expect(screen.queryByText(DESKTOP_LINE)).toBeNull();
    cleanup();
    answer("unknown");
    render(<WhereKleioLives onAlreadyHaveHost={() => {}} />);
    expect(await screen.findByText(DESKTOP_LINE)).toBeDefined();
  });

  it("opens the pairing window for a host you already have, and sets nothing up", async () => {
    answer("desktop");
    const already = vi.fn();
    render(<WhereKleioLives onAlreadyHaveHost={already} />);
    fireEvent.click(screen.getByRole("radio", { name: /I already have a host/ }));
    fireEvent.click(screen.getByRole("button", { name: "Pair with your host" }));
    expect(already).toHaveBeenCalledOnce();
    expect(calls("kleio_host_install")).toBe(0);
    expect(calls("kleio_this_mac_pair")).toBe(0);
  });

  it("installs, starts and connects this Mac, showing each step, then the finished lines", async () => {
    let paired: (value: unknown) => void = () => {};
    answer("laptop", undefined, () => new Promise((resolve) => (paired = resolve)));
    render(<WhereKleioLives onAlreadyHaveHost={() => {}} />);
    await screen.findByText(LAPTOP_LINE);
    fireEvent.click(screen.getByRole("button", { name: "Set up Kleio on this Mac" }));
    await waitFor(() => expect(calls("kleio_this_mac_pair")).toBe(1));
    expect(screen.getByRole("heading", { name: "Setting up Kleio on this Mac" })).toBeDefined();
    expect(steps()).toEqual([
      "Install Kleio on this MacDone",
      "Start itDone",
      "Connect this MacIn progress",
    ]);
    // The install came first, then the pairing.
    expect(invokeMock.mock.calls.map(([cmd]) => cmd)).toEqual([
      "kleio_this_mac_kind",
      "kleio_host_install",
      "kleio_this_mac_pair",
    ]);
    paired({ host: "this-mac", admin: true });
    expect(
      await screen.findByRole("heading", { name: "Kleio is set up on this Mac" }),
    ).toBeDefined();
    expect(
      screen.getByText(
        "You can close this window. Your iPhone still reaches Kleio while this Mac is awake.",
      ),
    ).toBeDefined();
    expect(screen.getByText(LID_LINE)).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Open Kleio" }));
    expect(relaunch).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "Opening…" })).toHaveProperty("disabled", true);
  });

  it("has no lid line on a desktop", async () => {
    answer("desktop");
    render(<WhereKleioLives onAlreadyHaveHost={() => {}} />);
    await screen.findByText(DESKTOP_LINE);
    fireEvent.click(screen.getByRole("button", { name: "Set up Kleio on this Mac" }));
    expect(
      await screen.findByRole("heading", { name: "Kleio is set up on this Mac" }),
    ).toBeDefined();
    expect(screen.queryByText(LID_LINE)).toBeNull();
  });

  it("shows an error in plain words at its step, with Try again", async () => {
    let fail = true;
    answer("laptop", async (tell) => {
      tell("copying");
      tell("starting");
      if (fail)
        throw "Another app on this Mac is using port 8443, which Kleio's host needs. Quit it, then try again.";
      tell("checking");
      return { version: "2.2.0+abc" };
    });
    render(<WhereKleioLives onAlreadyHaveHost={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Set up Kleio on this Mac" }));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Another app on this Mac is using port 8443, which Kleio's host needs. Quit it, then try again.",
    );
    expect(steps()).toEqual(["Install Kleio on this MacDone", "Start it", "Connect this Mac"]);
    expect(calls("kleio_this_mac_pair")).toBe(0);
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(
      await screen.findByRole("heading", { name: "Kleio is set up on this Mac" }),
    ).toBeDefined();
    expect(calls("kleio_host_install")).toBe(2);
  });

  it("with navigator.onLine stuck false, still sets up and connects this Mac", async () => {
    answer("laptop");
    online(false);
    render(<WhereKleioLives onAlreadyHaveHost={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Set up Kleio on this Mac" }));
    expect(
      await screen.findByRole("heading", { name: "Kleio is set up on this Mac" }),
    ).toBeDefined();
    expect(calls("kleio_this_mac_pair")).toBe(1);
  });

  const RELAY_UNREACHABLE =
    "Kleio can't reach the relay in this QR code (example.com). Check this device is online, or try another network.";

  it("offline, says Kleio needs the internet when connecting can't get through; online again, Try again works", async () => {
    let fail = true;
    answer("laptop", undefined, async () => {
      if (fail) throw RELAY_UNREACHABLE;
      return { host: "this-mac", admin: true };
    });
    online(false);
    render(<WhereKleioLives onAlreadyHaveHost={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Set up Kleio on this Mac" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(OFFLINE);
    expect(alert.textContent).toContain("Kleio needs the internet once to finish setting up.");
    expect(steps()).toEqual(["Install Kleio on this MacDone", "Start itDone", "Connect this Mac"]);
    fail = false;
    online(true);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(
      await screen.findByRole("heading", { name: "Kleio is set up on this Mac" }),
    ).toBeDefined();
  });

  it("online, a connection that can't get through keeps the link's own words", async () => {
    answer("desktop", undefined, async () => {
      throw RELAY_UNREACHABLE;
    });
    render(<WhereKleioLives onAlreadyHaveHost={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Set up Kleio on this Mac" }));
    expect((await screen.findByRole("alert")).textContent).toBe(RELAY_UNREACHABLE);
  });

  it("shows the host's own words when the pairing can't reach a relay, and Back returns to the choice", async () => {
    answer("desktop", undefined, async () => {
      throw OFFLINE;
    });
    render(<WhereKleioLives onAlreadyHaveHost={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Set up Kleio on this Mac" }));
    expect((await screen.findByRole("alert")).textContent).toBe(OFFLINE);
    expect(steps()).toEqual(["Install Kleio on this MacDone", "Start itDone", "Connect this Mac"]);
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByRole("heading", { name: "Where should Kleio live?" })).toBeDefined();
  });
});
