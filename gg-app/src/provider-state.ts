// What an AI provider's stored API key is good for, read from the host's
// status. One place, so the tile, the count, Setup and Home never disagree.
import type { AuthProvider } from "./agent";

/**
 * The provider's only way in is a key the provider never confirmed: saved with
 * no free check to run, or with the check out of reach. It is usable (chat is
 * how it gets proved), but it is not "connected" until a reply comes back.
 */
export function keyNotChecked(p: AuthProvider): boolean {
  return p.keyState === "unchecked" && !(p.connectedMethods ?? []).includes("oauth");
}

/** Connected, and known to work: what "N connected" counts. */
export function connectedForSure(p: AuthProvider): boolean {
  return p.connected && !keyNotChecked(p);
}

export const KEY_NOT_CHECKED = "Key saved, not checked yet";

/**
 * The provider refused the stored key mid-chat and nothing else connects it.
 * The host set the key aside: it is still on file, but no longer used.
 */
export function keyRefused(p: AuthProvider): boolean {
  return p.keyState === "refused" && !p.connected;
}

export const KEY_REFUSED = "Key refused";

/** The first provider whose only way in is a key it refused, if any. */
export function refusedProvider(providers: readonly AuthProvider[]): AuthProvider | undefined {
  return providers.find(keyRefused);
}
