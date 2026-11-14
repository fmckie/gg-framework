// "On this Mac": this Mac as Kleio's host, macOS only (kleio/host_install.rs).
// The app installs the host it carries, pairs itself with it as admin, and
// updates it after an app update.

import { Channel, invoke } from "@tauri-apps/api/core";
import type { HostRecord } from "./useKleioRemote";

export type MacKind = "laptop" | "desktop" | "unknown";
/** Each step of the install, as it begins. */
export type InstallStep = "copying" | "starting" | "checking";
/** What the update check found (host_install.rs `HostUpdate`). */
export type HostUpdate = "notInstalled" | "upToDate" | "waiting" | "update";

/** What setup says without the internet: host_install.rs's OFFLINE, word for word. */
export const OFFLINE =
  "Kleio needs the internet once to finish setting up. Connect this Mac, then try again.";

/** The Mac app, which can be Kleio's host: never the iPhone, Windows or Linux. */
export function canHostHere(doc: Document = document): boolean {
  return doc.documentElement.classList.contains("platform-macos");
}

export const thisMac = {
  /** Laptop, desktop or unknown, from `pmset -g batt`. */
  kind: () => invoke<MacKind>("kleio_this_mac_kind"),
  /** Installs (or reinstalls) the host, telling `onStep` each step, and waits until it answers. */
  install: (onStep?: (step: InstallStep) => void) =>
    invoke<{ version: string }>(
      "kleio_host_install",
      onStep ? { onStep: new Channel<InstallStep>(onStep) } : {},
    ),
  /** Pairs this Mac with that host, as admin, with no Allow asked. Applies at the next launch. */
  pair: () => invoke<HostRecord>("kleio_this_mac_pair"),
  /** Once a launch: updates the host this app installed, if the app carries a newer one. */
  update: () => invoke<HostUpdate>("kleio_host_update"),
};
