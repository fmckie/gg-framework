// What Ollama is doing on the host, read from the host's local-models reply.
// One place, so the Ollama tile, the Local models window and the Hugging Face
// window all say the same thing.
import type { LocalModelsState } from "./agent";
import { privateServers } from "./kleio/privateModels";

/**
 * `missing`: the host looked and couldn't find Ollama.
 * `stopped`: installed, not answering.
 * `unreachable`: not answering, and the host didn't say whether it is installed
 *   (an older host).
 * `empty`: running, with no models.
 * `ready`: running, with at least one model.
 */
export type OllamaState = "missing" | "stopped" | "unreachable" | "empty" | "ready";

export const OLLAMA_DOWNLOAD_URL = "https://ollama.com/download";
export const OLLAMA_DOWNLOAD_LABEL = "ollama.com/download";

export function ollamaState(local: LocalModelsState): OllamaState {
  const server = privateServers(local).ollama;
  if (server.reachable) return (server.endpoint?.models.length ?? 0) > 0 ? "ready" : "empty";
  if (local.ollama?.installed === false) return "missing";
  if (local.ollama?.installed === true) return "stopped";
  return "unreachable";
}

/** Whether Ollama can take a download or serve a model right now. */
export function ollamaRunning(state: OllamaState): boolean {
  return state === "empty" || state === "ready";
}

/** The Ollama tile's word or two. */
export function ollamaTileWords(local: LocalModelsState): string {
  const server = privateServers(local).ollama;
  switch (ollamaState(local)) {
    case "missing":
      return "Not installed";
    case "stopped":
      return "Not running";
    case "unreachable":
      // Not scanned yet says nothing about it; a scan that got no answer does.
      return server.endpoint ? "Not running" : "No key needed";
    case "empty":
      return "Running, no models";
    case "ready":
      return server.usableModels > 0
        ? `${server.usableModels} model${server.usableModels === 1 ? "" : "s"}`
        : "Running";
  }
}

/**
 * The sentence for a state that needs the user, in the window and in the
 * re-check's message. `null` when Ollama has models. For `missing`, the
 * download address is spoken as text here; the window draws it as a link.
 */
export function ollamaWords(state: OllamaState, hostLabel: string): string | null {
  switch (state) {
    case "missing":
      return `Kleio couldn't find Ollama on ${hostLabel}. Ollama runs models on your own computer, free. Download it from ${OLLAMA_DOWNLOAD_LABEL}, open it on ${hostLabel}, then press Check again.`;
    case "stopped":
      return `Ollama is installed on ${hostLabel} but isn't running. Open Ollama there, then press Check again.`;
    case "unreachable":
      return `Ollama isn't running on ${hostLabel}. Open Ollama there, then press Check again.`;
    case "empty":
      return "Ollama is running with no models yet.";
    case "ready":
      return null;
  }
}
