// Where Kleio lives, on a Mac that isn't paired (KleioGate): on this Mac,
// chosen by default, or on a host the person already has, which opens the
// pairing window. "On this Mac" installs the host the app carries, starts it
// and pairs this Mac with it as admin (thisMac.ts). A Mac to buy for Kleio,
// or a server, aren't offered yet.

import { useEffect, useId, useState } from "react";
import { relaunch } from "@tauri-apps/plugin-process";
import { StepBadge } from "./StepBadge";
import { OFFLINE, thisMac, type InstallStep, type MacKind } from "./thisMac";

type Choice = "this-mac" | "elsewhere";
type Step = "install" | "start" | "connect";
type Phase =
  | { readonly kind: "choose" }
  | { readonly kind: "working"; readonly step: Step }
  /** `step` is null when nothing was started (no internet). */
  | { readonly kind: "failed"; readonly step: Step | null; readonly error: string }
  | { readonly kind: "done" };

const STEPS: readonly { readonly step: Step; readonly text: string }[] = [
  { step: "install", text: "Install Kleio on this Mac" },
  { step: "start", text: "Start it" },
  { step: "connect", text: "Connect this Mac" },
];

const STEP_OF: Record<InstallStep, Step> = {
  copying: "install",
  starting: "start",
  checking: "start",
};

/** The line under "On this Mac", once the kind of Mac is known. */
export function thisMacLine(kind: MacKind | null): string | null {
  if (kind === null) return null;
  return kind === "laptop"
    ? "Your iPhone can use Kleio whenever this Mac is open and awake."
    : "Your iPhone can use Kleio whenever this Mac is on and awake.";
}

function errorText(e: unknown): string {
  const text = typeof e === "string" ? e : e instanceof Error ? e.message : "";
  return text.trim() || "Kleio couldn't set up this Mac. Try again.";
}

export function WhereKleioLives({
  onAlreadyHaveHost,
}: {
  /** "I already have a host": pair with it, as before. */
  onAlreadyHaveHost: () => void;
}): React.ReactElement {
  const [kind, setKind] = useState<MacKind | null>(null);
  const [choice, setChoice] = useState<Choice>("this-mac");
  const [phase, setPhase] = useState<Phase>({ kind: "choose" });
  const [opening, setOpening] = useState(false);
  const titleId = useId();
  const name = useId();

  useEffect(() => {
    let alive = true;
    thisMac.kind().then(
      (k) => alive && setKind(k),
      () => alive && setKind("unknown"),
    );
    return () => {
      alive = false;
    };
  }, []);

  const setUp = async (): Promise<void> => {
    // Pairing goes through a relay, so it can't finish offline: start nothing.
    if (navigator.onLine === false) {
      setPhase({ kind: "failed", step: null, error: OFFLINE });
      return;
    }
    let step: Step = "install";
    const at = (next: Step): void => {
      step = next;
      setPhase({ kind: "working", step: next });
    };
    at("install");
    try {
      await thisMac.install((s) => at(STEP_OF[s]));
      at("connect");
      await thisMac.pair();
      setPhase({ kind: "done" });
    } catch (e) {
      setPhase({ kind: "failed", step, error: errorText(e) });
    }
  };

  if (phase.kind === "done") {
    return (
      <>
        <h1 className="kleio-gate-title">Kleio is set up on this Mac</h1>
        <p className="kleio-gate-text">
          You can close this window. Your iPhone still reaches Kleio while this Mac is awake.
        </p>
        {kind === "laptop" && (
          <p className="kleio-gate-text">
            If you close the lid, Kleio pauses until you open it again.
          </p>
        )}
        <div className="kleio-gate-actions">
          <button
            type="button"
            className="btn btn-primary"
            disabled={opening}
            onClick={() => {
              setOpening(true);
              void relaunch();
            }}
          >
            {opening ? "Opening…" : "Open Kleio"}
          </button>
        </div>
      </>
    );
  }

  if (phase.kind === "working" || phase.kind === "failed") {
    const current = phase.step === null ? -1 : STEPS.findIndex((s) => s.step === phase.step);
    return (
      <>
        <h1 className="kleio-gate-title">Setting up Kleio on this Mac</h1>
        {phase.step !== null && (
          <ol className="kleio-where-steps" aria-live="polite">
            {STEPS.map((s, i) => (
              <li
                key={s.step}
                className="kleio-where-step"
                aria-current={i === current ? "step" : undefined}
              >
                <span>{s.text}</span>
                {i < current && <StepBadge mark="done" />}
                {i === current && phase.kind === "working" && <StepBadge mark="working" />}
              </li>
            ))}
          </ol>
        )}
        {phase.kind === "failed" && (
          <>
            <p className="kleio-gate-text" role="alert">
              {phase.error}
            </p>
            <div className="kleio-gate-actions">
              <button type="button" className="btn btn-primary" onClick={() => void setUp()}>
                Try again
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setPhase({ kind: "choose" })}
              >
                Back
              </button>
            </div>
          </>
        )}
      </>
    );
  }

  const line = thisMacLine(kind);
  return (
    <>
      <h1 className="kleio-gate-title" id={titleId}>
        Where should Kleio live?
      </h1>
      <p className="kleio-gate-text">
        Kleio runs on a Mac, and your iPhone reaches it there. It can be this one.
      </p>
      <fieldset className="kleio-where-options" aria-labelledby={titleId}>
        <label className="kleio-where-option">
          <input
            type="radio"
            name={name}
            value="this-mac"
            checked={choice === "this-mac"}
            onChange={() => setChoice("this-mac")}
          />
          <span className="kleio-where-option-text">
            <span className="kleio-where-option-title">On this Mac</span>
            {line && <span className="kleio-where-option-line">{line}</span>}
          </span>
        </label>
        <label className="kleio-where-option">
          <input
            type="radio"
            name={name}
            value="elsewhere"
            checked={choice === "elsewhere"}
            onChange={() => setChoice("elsewhere")}
          />
          <span className="kleio-where-option-text">
            <span className="kleio-where-option-title">I already have a host</span>
            <span className="kleio-where-option-line">
              Pair with Kleio on another Mac, such as a Mac mini.
            </span>
          </span>
        </label>
      </fieldset>
      <div className="kleio-gate-actions">
        {choice === "this-mac" ? (
          <button type="button" className="btn btn-primary" onClick={() => void setUp()}>
            Set up Kleio on this Mac
          </button>
        ) : (
          <button type="button" className="btn btn-primary" onClick={onAlreadyHaveHost}>
            Pair with your host
          </button>
        )}
      </div>
    </>
  );
}
