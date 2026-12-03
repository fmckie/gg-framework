import { describe, expect, it } from "vitest";
import { LoginCancelledError, cancellableSleep, raceCancel, throwIfCancelled } from "./cancel.js";

describe("sign-in cancel helpers", () => {
  it("ends a sleep at once when the signal aborts", async () => {
    const controller = new AbortController();
    const started = Date.now();
    const sleeping = cancellableSleep(60_000, controller.signal);
    controller.abort();
    await expect(sleeping).rejects.toBeInstanceOf(LoginCancelledError);
    expect(Date.now() - started).toBeLessThan(1_000);
  });

  it("sleeps the full time with no signal, and refuses to start once aborted", async () => {
    await expect(cancellableSleep(5, undefined)).resolves.toBeUndefined();
    const controller = new AbortController();
    controller.abort();
    await expect(cancellableSleep(5, controller.signal)).rejects.toBeInstanceOf(
      LoginCancelledError,
    );
    expect(() => throwIfCancelled(controller.signal)).toThrow(LoginCancelledError);
    expect(() => throwIfCancelled(undefined)).not.toThrow();
  });

  it("gives up on a promise that never settles, and passes a settled one through", async () => {
    const controller = new AbortController();
    const never = raceCancel(new Promise<string>(() => {}), controller.signal);
    controller.abort();
    await expect(never).rejects.toBeInstanceOf(LoginCancelledError);

    const live = new AbortController();
    await expect(raceCancel(Promise.resolve("code"), live.signal)).resolves.toBe("code");
    await expect(raceCancel(Promise.reject(new Error("denied")), live.signal)).rejects.toThrow(
      "denied",
    );
  });

  it("swallows the abandoned promise's late failure", async () => {
    const controller = new AbortController();
    let fail: (err: Error) => void = () => {};
    const slow = new Promise<string>((_, reject) => {
      fail = reject;
    });
    const raced = raceCancel(slow, controller.signal);
    controller.abort();
    await expect(raced).rejects.toBeInstanceOf(LoginCancelledError);
    // Would surface as an unhandled rejection (a failed test run) if not caught.
    fail(new Error("late"));
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
});
