import { openUrl } from "./agent";
import {
  OLLAMA_DOWNLOAD_LABEL,
  OLLAMA_DOWNLOAD_URL,
  ollamaWords,
  type OllamaState,
} from "./ollama-state";
import { theme } from "./theme";

export const LINK_STYLE: React.CSSProperties = {
  padding: 0,
  font: "inherit",
  border: "none",
  background: "none",
  cursor: "pointer",
  textDecoration: "underline",
};

/**
 * What Ollama needs from the user, in the same words wherever it is said (the
 * Local models window, the Hugging Face window). The download address opens in
 * the browser: Kleio never installs or starts Ollama itself.
 */
export function OllamaNotice({
  state,
  hostLabel,
}: {
  state: OllamaState;
  hostLabel: string;
}): React.ReactElement | null {
  const words = ollamaWords(state, hostLabel);
  if (!words) return null;
  if (state !== "missing") return <>{words}</>;
  const [before, after] = words.split(OLLAMA_DOWNLOAD_LABEL);
  return (
    <>
      {before}
      <button
        type="button"
        className="link-btn"
        style={{ ...LINK_STYLE, color: theme.accent }}
        onClick={() => void openUrl(OLLAMA_DOWNLOAD_URL)}
      >
        {OLLAMA_DOWNLOAD_LABEL}
      </button>
      {after}
    </>
  );
}
