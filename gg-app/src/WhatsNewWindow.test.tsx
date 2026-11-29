import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { KLEIO_CHANGELOG } from "./kleio-changelog";
import { releaseText, WhatsNewWindow } from "./WhatsNewWindow";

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
});
