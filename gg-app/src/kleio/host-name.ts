/** What a host on this same Mac is called, wherever a host is named. */
export const THIS_MAC = "this Mac";

// The `host` of the host on this Mac, as Rust last said (kleio_remote_status).
let thisMacHost: string | null = null;

/** Kept from each kleio_remote_status, so every label agrees without asking again. */
export function rememberThisMacHost(host: string | null | undefined): void {
  thisMacHost = host?.trim() || null;
}

/** Whether `host` is the host on this Mac. */
export function isThisMac(host: string | null | undefined): boolean {
  return thisMacHost !== null && host?.trim() === thisMacHost;
}

/**
 * The Kleio host as people know it: "mac-mini-1.taila6c237.ts.net" becomes
 * "mac-mini-1". An IP address stays whole, since its first part means nothing
 * on its own. The host on this Mac is "this Mac", not its key's "kleio-…".
 */
export function shortHost(host: string): string {
  const name = host.trim();
  if (isThisMac(name)) return THIS_MAC;
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(name) || name.includes(":")) return name;
  return name.split(".")[0] || name;
}

/** A host label opening a sentence: "This Mac", "Your host"; a real name as it is. */
export function atStart(label: string): string {
  return label === THIS_MAC || label === "your host"
    ? `${label.charAt(0).toUpperCase()}${label.slice(1)}`
    : label;
}
