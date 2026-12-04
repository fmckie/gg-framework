// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { LocalModelsState, SidecarEvent } from "./agent";
import {
  getLocalModels,
  hfPull,
  hfPullCancel,
  hfPullStatus,
  hfSearch,
  openUrl,
  scanLocalModels,
} from "./agent";
import { HfPullModal } from "./HfPullModal";

const listeners = vi.hoisted(() => new Set<(e: SidecarEvent) => void>());

vi.mock("./agent", () => ({
  getLocalModels: vi.fn(),
  scanLocalModels: vi.fn(),
  openUrl: vi.fn(async () => {}),
  hfSearch: vi.fn(),
  hfPull: vi.fn(),
  hfPullStatus: vi.fn(),
  hfPullCancel: vi.fn(),
  // The component filters frames with this guard; mirror its check so the mock
  // factory (which replaces the whole module) keeps it working.
  isHfPullEvent: (e: SidecarEvent): boolean =>
    e.type === "hf_pull" &&
    typeof e.data === "object" &&
    e.data !== null &&
    typeof (e.data as { repo?: unknown }).repo === "string" &&
    typeof (e.data as { phase?: unknown }).phase === "string",
  subscribe: (fn: (e: SidecarEvent) => void) => {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
}));

const hfSearchMock = vi.mocked(hfSearch);
const hfPullMock = vi.mocked(hfPull);
const hfPullStatusMock = vi.mocked(hfPullStatus);
const hfPullCancelMock = vi.mocked(hfPullCancel);
const getLocalModelsMock = vi.mocked(getLocalModels);
const scanLocalModelsMock = vi.mocked(scanLocalModels);

const OLLAMA_ROW = {
  id: "ollama",
  label: "Ollama",
  baseUrl: "http://127.0.0.1:11434/v1",
  kind: "ollama" as const,
  custom: false,
  reachable: true,
  models: [],
};
const RUNNING: LocalModelsState = { endpoints: [OLLAMA_ROW], ollama: { installed: true } };
const STOPPED: LocalModelsState = {
  endpoints: [{ ...OLLAMA_ROW, reachable: false }],
  ollama: { installed: true },
};
const MISSING: LocalModelsState = {
  endpoints: [{ ...OLLAMA_ROW, reachable: false }],
  ollama: { installed: false },
};
/** What the host says Ollama is doing, now and on the next look. */
function hostHas(state: LocalModelsState): void {
  getLocalModelsMock.mockResolvedValue(state);
  scanLocalModelsMock.mockResolvedValue(state);
}

const PULL = {
  repo: "HuggingFaceTB/SmolLM2-135M-Instruct-GGUF",
  model: "hf.co/HuggingFaceTB/SmolLM2-135M-Instruct-GGUF:Q4_K_M",
  tag: "Q4_K_M",
  file: "smollm2-135m-instruct-q4_k_m.gguf",
  sizeBytes: 86_000_000,
  phase: "preparing" as const,
  percent: 0,
};

/** Deliver one frame the way the sidecar/Rust fan-out would. */
async function emit(type: string, data: Record<string, unknown> = {}): Promise<void> {
  await act(async () => {
    for (const fn of listeners) fn({ type, data } as SidecarEvent);
    await Promise.resolve();
  });
}

beforeEach(() => {
  listeners.clear();
  hfSearchMock.mockReset();
  hfPullMock.mockReset();
  hfPullStatusMock.mockReset().mockResolvedValue(null);
  hfPullCancelMock.mockReset().mockResolvedValue(undefined);
  getLocalModelsMock.mockReset();
  scanLocalModelsMock.mockReset();
  vi.mocked(openUrl).mockClear();
  hostHas(RUNNING);
});
afterEach(cleanup);

describe("HfPullModal search", () => {
  it("searches after typing and lists Hub repos with download counts", async () => {
    hfSearchMock.mockResolvedValue([
      { id: "Qwen/Qwen3-Coder-30B-GGUF", downloads: 2_400_000, likes: 900, updatedAt: null },
    ]);
    await act(async () => {
      render(<HfPullModal onClose={vi.fn()} />);
    });

    await act(async () => {
      fireEvent.change(screen.getByRole("combobox", { name: "Search Hugging Face models" }), {
        target: { value: "qwen3 coder" },
      });
    });
    await waitFor(() => expect(hfSearchMock).toHaveBeenCalledWith("qwen3 coder"));

    const option = await screen.findByRole("option");
    expect(option.textContent).toContain("Qwen/Qwen3-Coder-30B-GGUF");
    expect(option.textContent).toContain("2.4M downloads");
    expect(option.getAttribute("aria-selected")).toBe("true");
  });

  it("ignores a stored finished pull from a previous session", async () => {
    hfPullStatusMock.mockResolvedValue({ ...PULL, phase: "success", percent: 100 });
    await act(async () => {
      render(<HfPullModal onClose={vi.fn()} />);
    });
    // Fresh search view, not the stale success screen.
    expect(screen.getByRole("combobox", { name: "Search Hugging Face models" })).toBeTruthy();
  });

  it("marks its footer's Close as the head's × again, for the phone to drop", async () => {
    const onClose = vi.fn();
    await act(async () => {
      render(<HfPullModal onClose={onClose} />);
    });
    const close = screen
      .getAllByRole("button", { name: "Close" })
      .find((button) => button.closest(".modal-actions"));
    if (!close) throw new Error("no footer Close");
    expect(close.classList.contains("modal-btn-close")).toBe(true);
    expect(close.parentElement?.children).toHaveLength(1);
    fireEvent.click(close);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("surfaces a failed search as an alert, not a silent empty list", async () => {
    hfSearchMock.mockRejectedValue(new Error("Hugging Face responded 503"));
    await act(async () => {
      render(<HfPullModal onClose={vi.fn()} />);
    });
    await act(async () => {
      fireEvent.change(screen.getByRole("combobox"), { target: { value: "llama" } });
    });
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("Hugging Face responded 503");
  });
});

describe("HfPullModal install", () => {
  it("starts the pull on click and tracks progress events to success", async () => {
    hfPullMock.mockResolvedValue({ ...PULL });
    await act(async () => {
      render(<HfPullModal onClose={vi.fn()} />);
    });
    await act(async () => {
      fireEvent.change(screen.getByRole("combobox"), { target: { value: "smollm" } });
    });
    hfSearchMock.mockResolvedValue([{ id: PULL.repo, downloads: 5, likes: 1, updatedAt: null }]);
    await waitFor(() => expect(hfSearchMock).toHaveBeenCalled());
    const option = await screen.findByRole("option");

    await act(async () => {
      fireEvent.click(option);
    });
    await waitFor(() => expect(hfPullMock).toHaveBeenCalledWith(PULL.repo));

    // Progress frames from the sidecar drive the bar.
    await emit("hf_pull", {
      ...PULL,
      phase: "downloading",
      percent: 42,
      detail: "42% 36 MB/86 MB",
    });
    const bar = screen.getByRole("progressbar");
    expect(bar.getAttribute("aria-valuenow")).toBe("42");

    await emit("hf_pull", { ...PULL, phase: "success", percent: 100 });
    expect(screen.getByText(/Installed/i)).toBeTruthy();
    expect(screen.getByText("Done")).toBeTruthy();
  });

  it("reattaches to a pull that was already running when opened", async () => {
    hfPullStatusMock.mockResolvedValue({ ...PULL, phase: "downloading", percent: 10 });
    await act(async () => {
      render(<HfPullModal onClose={vi.fn()} />);
    });
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("10");
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it("maps an error frame to the failure message with a retry path", async () => {
    hfPullMock.mockResolvedValue({ ...PULL });
    await act(async () => {
      render(<HfPullModal onClose={vi.fn()} />);
    });
    await act(async () => {
      fireEvent.change(screen.getByRole("combobox"), { target: { value: "smollm" } });
    });
    hfSearchMock.mockResolvedValue([{ id: PULL.repo, downloads: 5, likes: 1, updatedAt: null }]);
    const option = await screen.findByRole("option");
    await act(async () => {
      fireEvent.click(option);
    });
    await emit("hf_pull", {
      ...PULL,
      phase: "error",
      error:
        "This Ollama version can't pull from Hugging Face (a 0.32 manifest bug). Upgrade Ollama, then try again.",
    });
    expect(screen.getByRole("alert").textContent).toContain("Upgrade Ollama");

    // Back to search for the next attempt.
    await act(async () => {
      fireEvent.click(screen.getByText("Download another"));
    });
    expect(screen.getByRole("combobox")).toBeTruthy();
  });

  it("cancel button asks the sidecar to kill the child process", async () => {
    hfPullStatusMock.mockResolvedValue({ ...PULL, phase: "downloading", percent: 5 });
    await act(async () => {
      render(<HfPullModal onClose={vi.fn()} />);
    });
    await act(async () => {
      fireEvent.click(screen.getByText("Cancel download"));
    });
    expect(hfPullCancelMock).toHaveBeenCalledOnce();
  });
});

describe("HfPullModal without Ollama", () => {
  async function show(): Promise<void> {
    await act(async () => {
      render(<HfPullModal onClose={vi.fn()} hostLabel="this Mac" />);
    });
  }
  const notice = (): string => screen.getByRole("status").textContent ?? "";

  it("offers no search while Ollama is missing, and says where to get it", async () => {
    hostHas(MISSING);
    await show();

    expect(screen.queryByRole("combobox")).toBeNull();
    expect(notice()).toBe(
      "Models from Hugging Face are downloaded into Ollama. Kleio couldn't find Ollama on this Mac. Ollama runs models on your own computer, free. Download it from ollama.com/download, open it on this Mac, then press Check again.",
    );
    fireEvent.click(screen.getByRole("button", { name: "ollama.com/download" }));
    expect(vi.mocked(openUrl).mock.calls).toEqual([["https://ollama.com/download"]]);
    expect(hfSearchMock).not.toHaveBeenCalled();
  });

  it("offers no search while Ollama is stopped, and the search once Check again finds it", async () => {
    hostHas(STOPPED);
    await show();
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(notice()).toContain(
      "Ollama is installed on this Mac but isn't running. Open Ollama there, then press Check again.",
    );

    scanLocalModelsMock.mockResolvedValue(RUNNING);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Check again" }));
    });
    expect(screen.getByRole("combobox")).toBeTruthy();
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByRole("button", { name: "Check again" })).toBeNull();
  });

  it("still shows a download that is already running, whatever Ollama's last answer was", async () => {
    hostHas(STOPPED);
    hfPullStatusMock.mockResolvedValue({ ...PULL, phase: "downloading", percent: 40 });
    await show();
    expect(screen.getByRole("progressbar")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Check again" })).toBeNull();
  });

  it("after a download fails for want of Ollama, offers Check again, not another download", async () => {
    await show();
    hfSearchMock.mockResolvedValue([{ id: PULL.repo, downloads: 5, likes: 1, updatedAt: null }]);
    hfPullMock.mockResolvedValue(PULL);
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "smollm2" } });
    await waitFor(() => expect(screen.getByRole("option")).toBeTruthy());
    await act(async () => {
      fireEvent.click(screen.getByRole("option"));
    });

    // Ollama was quit partway: the host says why, and the next look agrees.
    scanLocalModelsMock.mockResolvedValue(STOPPED);
    await emit("hf_pull", {
      ...PULL,
      phase: "error",
      error: "Ollama isn't running on this host. Open Ollama, then try again.",
    });
    await waitFor(() => expect(screen.getByRole("button", { name: "Check again" })).toBeTruthy());
    expect(
      screen.getByText("Ollama isn't running on this host. Open Ollama, then try again."),
    ).toBeTruthy();
    expect(screen.queryByText("Download another")).toBeNull();

    // Ollama is opened again: back to the search, with the failure cleared.
    scanLocalModelsMock.mockResolvedValue(RUNNING);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Check again" }));
    });
    expect(screen.getByRole("combobox")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("when the host refuses to start a download for want of Ollama, says what to do", async () => {
    await show();
    hfSearchMock.mockResolvedValue([{ id: PULL.repo, downloads: 5, likes: 1, updatedAt: null }]);
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "smollm2" } });
    await waitFor(() => expect(screen.getByRole("option")).toBeTruthy());

    // Ollama was quit after the window opened: the host refuses, and the next look agrees.
    hfPullMock.mockRejectedValue(
      new Error("Ollama isn't running on this host. Open Ollama, then try again."),
    );
    scanLocalModelsMock.mockResolvedValue(STOPPED);
    await act(async () => {
      fireEvent.click(screen.getByRole("option"));
    });

    await waitFor(() => expect(screen.getByRole("button", { name: "Check again" })).toBeTruthy());
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(notice()).toContain("Ollama is installed on this Mac but isn't running.");
  });

  it("keeps Download another after a failure that had nothing to do with Ollama", async () => {
    hfPullStatusMock.mockResolvedValue(null);
    await show();
    await emit("hf_pull", { ...PULL, phase: "error", error: "Hugging Face has no GGUF file." });
    await waitFor(() => expect(scanLocalModelsMock).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Download another")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Check again" })).toBeNull();
  });

  it("doesn't block the search on a host that can't be asked about Ollama", async () => {
    getLocalModelsMock.mockRejectedValue(new Error("not ready"));
    scanLocalModelsMock.mockRejectedValue(new Error("not ready"));
    await show();
    // Nothing known: no claim that Ollama is missing, and no dead end either.
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByRole("button", { name: "Check again" })).toBeNull();
  });
});
