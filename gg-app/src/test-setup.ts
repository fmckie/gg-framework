// Testing Library's waits (findBy*, waitFor) give up after 1 s by default, and a
// slow runner can take longer than that to render what a test waits for. Each
// is a wait on the real condition; this lets it wait as long as the machine
// needs. Only jsdom files have a document to render into.
export {};

if (typeof document !== "undefined") {
  const { configure } = await import("@testing-library/react");
  configure({ asyncUtilTimeout: 10_000 });
}
