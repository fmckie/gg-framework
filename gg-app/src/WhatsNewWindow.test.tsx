import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CHANGELOG } from "./changelog";
import { KLEIO_CHANGELOG } from "./kleio-changelog";
import { formatReleaseDate, releaseText, splitHeadline, WhatsNewWindow } from "./WhatsNewWindow";

describe("releaseText", () => {
  it("renders explicit and known specifics as themed inline highlights", () => {
    const html = renderToStaticMarkup(
      <>{releaseText("Turn on `Autopilot` for GPT-5.6 and save 90 MB.")}</>,
    );

    expect(html).not.toContain("`");
    expect(html.match(/class="whatsnew-highlight"/g)).toHaveLength(3);
    expect(html).toContain(">Autopilot</strong>");
    expect(html).toContain(">GPT-5.6</strong>");
    expect(html).toContain(">90 MB</strong>");
  });

  it("features the latest release before separating the update history", () => {
    const html = renderToStaticMarkup(
      <WhatsNewWindow
        entries={[
          { version: "2.3.0", date: "2026-12-01", items: ["Made-up newer note."] },
          { version: "2.2.0", date: "2026-11-29", items: ["Made-up older note."] },
        ]}
      />,
    );
    const latestIndex = html.indexOf("whatsnew-section latest");
    const historyIndex = html.indexOf("Previous updates");

    expect(latestIndex).toBeGreaterThan(-1);
    expect(html.match(/whatsnew-section latest/g)).toHaveLength(1);
    expect(html).toContain('class="badge"');
    expect(historyIndex).toBeGreaterThan(latestIndex);
  });

  it("shows Kleio's own notes under Kleio's name, never upstream's", () => {
    const html = renderToStaticMarkup(<WhatsNewWindow />);

    expect(html).toContain("What&#x27;s new in Kleio");
    expect(html).toContain(`v${KLEIO_CHANGELOG[0]!.version}`);
    expect(html).not.toContain("v0.73.2");
  });

  it("renders KLEIO_CHANGELOG by default, never upstream's CHANGELOG", () => {
    const html = renderToStaticMarkup(<WhatsNewWindow />);
    const upstream = CHANGELOG[0]!;

    expect(html).toBe(renderToStaticMarkup(<WhatsNewWindow entries={KLEIO_CHANGELOG} />));
    expect(KLEIO_CHANGELOG.map((entry) => entry.version)).not.toContain(upstream.version);
    expect(html).not.toContain(`Version ${upstream.version}`);
    expect(html).not.toContain(`v${upstream.version}`);
  });

  it("leads the header with the latest Kleio version and its date", () => {
    const html = renderToStaticMarkup(<WhatsNewWindow />);
    const latest = KLEIO_CHANGELOG[0]!;

    expect(html).toContain("Just updated");
    expect(html).toContain(`Version ${latest.version} · ${formatReleaseDate(latest.date)}`);
  });

  it("folds older releases into closed rows after the featured one", () => {
    const html = renderToStaticMarkup(
      <WhatsNewWindow
        entries={[
          { version: "2.3.0", date: "2026-12-01", items: ["Made-up newer note."] },
          { version: "2.2.0", date: "2026-11-29", items: ["Made-up older note. With more."] },
          { version: "2.1.0", date: "2026-11-20", items: ["One.", "Two."] },
        ]}
      />,
    );

    expect(html).toContain("Version 2.3.0 · ");
    expect(html.match(/<details/g)).toHaveLength(2);
    expect(html).not.toContain("<details open");
    expect(html.indexOf("<details")).toBeGreaterThan(html.indexOf("whatsnew-section latest"));
    expect(html).toContain(">1 change<");
    expect(html).toContain(">2 changes<");
  });
});

describe("splitHeadline", () => {
  it("splits at the first sentence end", () => {
    expect(splitHeadline("Scrolling works. It stays put! Really.")).toEqual([
      "Scrolling works.",
      "It stays put! Really.",
    ]);
  });

  it("never splits inside backticks or after an abbreviation", () => {
    expect(splitHeadline("Use `v1. now` e.g. this one. Then more.")).toEqual([
      "Use `v1. now` e.g. this one.",
      "Then more.",
    ]);
  });

  it("keeps a one-sentence bullet whole", () => {
    expect(splitHeadline("GPT-5.6 is here.")).toEqual(["GPT-5.6 is here.", ""]);
  });
});
