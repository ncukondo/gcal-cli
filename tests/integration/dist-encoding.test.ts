import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { BUILD_TIMEOUT_MS, buildCli, pathWithRealNode } from "./dist-helpers.ts";

const RUNTIMES = ["node", "bun"];

// Bun's bundler leaves some non-ASCII text raw, and Bun reads a file that starts
// with the `// @bun` pragma as Latin-1, so every such character came out garbled
// (#77). The installed CLI runs under node, but `bunx --bun` and the like still
// run it under bun, so check both.
// Requires `bun` and `node` on PATH.
describe("built CLI (#77)", () => {
  let outdir: string;
  let bundle: string;

  beforeAll(() => {
    outdir = mkdtempSync(join(tmpdir(), "gcal-dist-"));
    bundle = buildCli(outdir);
  }, BUILD_TIMEOUT_MS);

  afterAll(() => {
    rmSync(outdir, { recursive: true, force: true });
  });

  function runBundle(runtime: string, ...args: string[]): string {
    return execFileSync(runtime, [bundle, ...args], {
      encoding: "utf8",
      env: { ...process.env, PATH: pathWithRealNode() },
    });
  }

  it("has a node shebang and no `// @bun` pragma", () => {
    const [first, second] = readFileSync(bundle, "utf8").split("\n");
    expect(first).toBe("#!/usr/bin/env node");
    expect(second).not.toBe("// @bun");
  });

  it.each(RUNTIMES)("prints non-ASCII text from string literals intact under %s", (runtime) => {
    expect(runBundle(runtime, "update", "--help")).toContain("Datetime (YYYY-MM-DDTHH:MM) → timed");
  });

  it.each(RUNTIMES)("prints non-ASCII text from template literals intact under %s", (runtime) => {
    expect(runBundle(runtime, "add", "--help")).toContain('--location "A-2会議室"');
  });
});
