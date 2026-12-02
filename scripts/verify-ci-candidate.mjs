#!/usr/bin/env node
// Verification only: materializes the pinned checkout and runs each CI step in it.
// No network transport, publication or write-token path.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { devNull, homedir, tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isolatedEnvironment } from "./consumer-contract.mjs";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const SHA = /^[0-9a-f]{40}$/;
const GIT_OPTIONS = [
  "-c",
  "core.hooksPath=" + devNull,
  "-c",
  "core.fsmonitor=false",
  "-c",
  "core.autocrlf=false",
  "-c",
  "credential.helper=",
  "-c",
  "http.extraHeader=",
  "-c",
  "http.followRedirects=false",
  "-c",
  "protocol.allow=never",
  "-c",
  "submodule.recurse=false",
  "-c",
  "fetch.fsckObjects=true",
  "-c",
  "transfer.fsckObjects=true",
  "-c",
  "gc.auto=0",
  // Every directory below is chosen by this script (the control checkout or a
  // temporary it created), and HEAD/tree identity is asserted separately, so
  // git's owner heuristic adds nothing here. Without this, hosted Windows runners
  // fail: the workspace is owned by BUILTIN\Administrators and the global config
  // where actions/checkout registers safe.directory is deliberately not loaded.
  "-c",
  "safe.directory=*",
];

function git(directory, args, env, { local = false } = {}) {
  const result = spawnSync(
    "git",
    [
      ...GIT_OPTIONS,
      ...(local ? ["-c", "protocol.file.allow=always"] : []),
      "-C",
      directory,
      ...args,
    ],
    {
      env: { ...env, GIT_LFS_SKIP_SMUDGE: "1" },
      encoding: "utf8",
      timeout: 60_000,
      maxBuffer: 16 * 1024 * 1024,
      killSignal: "SIGKILL",
      windowsHide: true,
    },
  );
  if (result.error || result.status !== 0) {
    // Bounded diagnostics only; git's stderr is a log, never an input.
    const detail = (result.error?.code ?? result.stderr ?? "").trim().slice(0, 1000);
    throw new Error("verification-git-failed: " + args[0] + (detail ? "\n" + detail : ""));
  }
  return result.stdout.trim();
}

function materialize(repo, sha, destination, env) {
  assert.match(sha, SHA, "invalid-checkout-sha");
  assert.ok(!existsSync(destination), "checkout-already-exists");
  mkdirSync(dirname(destination), { recursive: true });
  git(
    dirname(destination),
    [
      "clone",
      "--no-local",
      "--no-hardlinks",
      "--no-checkout",
      "--no-tags",
      "--",
      realpathSync(repo),
      destination,
    ],
    env,
    { local: true },
  );
  git(destination, ["checkout", "--detach", "--force", sha], env);
  assert.equal(git(destination, ["rev-parse", "HEAD"], env), sha, "materialized-head-mismatch");
}

function runShell(kind, script) {
  assert.ok(kind === "bash" && script, "invalid-ci-shell");
  assert.ok(
    process.env.KLEIO_CI_ROOT && SHA.test(process.env.KLEIO_CI_SHA ?? ""),
    "missing-verified-checkout",
  );
  const workdir = relative(realpathSync(process.env.KLEIO_CI_ROOT), realpathSync(process.cwd()));
  assert.ok(!workdir.startsWith("..") && !isAbsolute(workdir), "execution-directory-mismatch");
  const env = { ...process.env };
  assert.equal(
    git(process.env.KLEIO_CI_ROOT, ["rev-parse", "HEAD"], env),
    process.env.KLEIO_CI_SHA,
    "execution-head-mismatch",
  );
  env.RUSTUP_HOME ??= join(homedir(), ".rustup");
  env.CARGO_HOME ??= join(homedir(), ".cargo");
  env.GITHUB_WORKSPACE = process.env.KLEIO_CI_ROOT;
  env.KLEIO_CONTROL_ROOT = ROOT;
  // Existing framework installs retain their reviewed lifecycle behavior;
  // pack/consumer install suppression is explicit inside the separate harness.
  delete env.npm_config_ignore_scripts;
  const args = ["--noprofile", "--norc", "-e", "-o", "pipefail", script];
  const result = spawnSync(kind, args, {
    cwd: process.cwd(),
    env,
    stdio: "inherit",
    timeout: 30 * 60_000,
    killSignal: "SIGKILL",
  });
  if (result.error || result.status !== 0) throw new Error("ci-child-failed");
}

async function main(args) {
  if (args[0] === "shell" && args.length === 3) return runShell(args[1], args[2]);
  assert.deepEqual(args, ["materialize"], "invalid-verifier-arguments");
  assert.ok(
    process.env.GITHUB_ACTIONS === "true" && process.env.RUNNER_ENVIRONMENT === "github-hosted",
    "hosted-runner-required",
  );
  const sha = process.env.GITHUB_SHA;
  const temporary = mkdtempSync(join(tmpdir(), "kleio-control-check-"));
  try {
    const env = isolatedEnvironment(temporary);
    assert.match(sha ?? "", SHA, "invalid-control-sha");
    assert.equal(git(ROOT, ["rev-parse", "HEAD"], env), sha, "control-checkout-unpinned");
    const destination = join(dirname(ROOT.replace(/[\\/]$/, "")), "subject");
    materialize(ROOT, sha, destination, env);
    const report = { sha, directory: realpathSync(destination) };
    // Only trusted, validated scalar values go to Actions command files.
    for (const value of [report.directory, report.sha])
      assert.ok(!/[\r\n]/.test(value), "invalid-ci-output");
    appendFileSync(
      process.env.GITHUB_ENV,
      `KLEIO_CI_ROOT=${report.directory}\nKLEIO_CI_SHA=${report.sha}\n`,
    );
    console.log(JSON.stringify(report));
  } finally {
    rmSync(temporary, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await main(process.argv.slice(2));
  } catch (error) {
    console.error(JSON.stringify({ status: "rejected", reason: error.message.slice(0, 4000) }));
    process.exitCode = 1;
  }
}
