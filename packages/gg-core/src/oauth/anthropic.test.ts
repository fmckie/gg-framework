import { afterEach, describe, expect, it, vi } from "vitest";
import { loginAnthropic } from "./anthropic.js";
import { LoginCancelledError } from "./cancel.js";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

describe("loginAnthropic cancel", () => {
  it("stops waiting for the pasted code when the signal aborts", async () => {
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const controller = new AbortController();
    const onOpenUrl = vi.fn();
    let promptSignal: AbortSignal | undefined;

    // Nobody ever pastes a code: before the signal this waited for ever.
    const login = loginAnthropic({
      onOpenUrl,
      onStatus: () => {},
      onPromptCode: (_message, signal) => {
        promptSignal = signal;
        return new Promise<string>(() => {});
      },
      signal: controller.signal,
    });
    await vi.waitFor(() => expect(onOpenUrl).toHaveBeenCalled());
    controller.abort();

    await expect(login).rejects.toBeInstanceOf(LoginCancelledError);
    // The prompt is told too, so a terminal prompt can take its line down.
    expect(promptSignal?.aborted).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not open the browser for a sign-in cancelled before it began", async () => {
    const controller = new AbortController();
    controller.abort();
    const onOpenUrl = vi.fn();
    await expect(
      loginAnthropic({
        onOpenUrl,
        onStatus: () => {},
        onPromptCode: async () => "",
        signal: controller.signal,
      }),
    ).rejects.toBeInstanceOf(LoginCancelledError);
    expect(onOpenUrl).not.toHaveBeenCalled();
  });
});
