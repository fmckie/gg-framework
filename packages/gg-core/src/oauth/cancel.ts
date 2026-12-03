/** Thrown by a sign-in whose caller's `signal` aborted (Cancel, a newer sign-in, a time limit). */
export class LoginCancelledError extends Error {
  constructor() {
    super("Sign-in was cancelled.");
    this.name = "LoginCancelledError";
  }
}

export function isLoginCancelled(err: unknown): err is LoginCancelledError {
  return err instanceof LoginCancelledError;
}

export function throwIfCancelled(signal: AbortSignal | undefined): void {
  if (signal?.aborted) throw new LoginCancelledError();
}

/** Sleep that ends at once, with LoginCancelledError, when `signal` aborts. */
export function cancellableSleep(ms: number, signal: AbortSignal | undefined): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new LoginCancelledError());
      return;
    }
    const onAbort = (): void => {
      clearTimeout(timer);
      reject(new LoginCancelledError());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/**
 * `promise`, or LoginCancelledError as soon as `signal` aborts. The abandoned
 * promise keeps running; its late rejection is swallowed.
 */
export function raceCancel<T>(promise: Promise<T>, signal: AbortSignal | undefined): Promise<T> {
  if (!signal) return promise;
  return new Promise<T>((resolve, reject) => {
    if (signal.aborted) {
      promise.catch(() => {});
      reject(new LoginCancelledError());
      return;
    }
    const onAbort = (): void => {
      promise.catch(() => {});
      reject(new LoginCancelledError());
    };
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (err: unknown) => {
        signal.removeEventListener("abort", onAbort);
        reject(err instanceof Error ? err : new Error(String(err)));
      },
    );
  });
}
