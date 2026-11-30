import type { RecentSession } from "./agent";

/** Folder name of GG Motion's video workspace inside the projects root. */
export const MOTION_FOLDER_NAME = "Kleio Motion";

// The folder's name before Kleio, kept while it holds the only Motion chats.
export const LEGACY_MOTION_FOLDER_NAME = "GG Motion";

/** GG Motion's workspace path, joined with the projects root's own separator. */
export function motionWorkspacePath(projectsRoot: string, folder = MOTION_FOLDER_NAME): string {
  const sep = projectsRoot.includes("\\") && !projectsRoot.includes("/") ? "\\" : "/";
  const root = projectsRoot.replace(/[\\/]+$/, "");
  return `${root}${sep}${folder}`;
}

/**
 * The Motion folder to open and its chats: Kleio Motion, unless the legacy
 * folder has Motion chats and Kleio Motion has none, so earlier work stays listed.
 */
export async function resolveMotionWorkspace(
  projectsRoot: string,
  list: (cwd: string) => Promise<RecentSession[]>,
): Promise<{ root: string; sessions: RecentSession[] }> {
  const root = motionWorkspacePath(projectsRoot);
  const legacyRoot = motionWorkspacePath(projectsRoot, LEGACY_MOTION_FOLDER_NAME);
  const [sessions, legacySessions] = await Promise.all([list(root), list(legacyRoot)]);
  if (sessions.length === 0 && legacySessions.length > 0) {
    return { root: legacyRoot, sessions: legacySessions };
  }
  return { root, sessions };
}
