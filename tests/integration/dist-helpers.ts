import { execFileSync } from "node:child_process";
import { delimiter, join, resolve } from "node:path";

const BUILD_SCRIPT = resolve(import.meta.dirname, "../../scripts/build.ts");

export const BUILD_TIMEOUT_MS = 60_000;

/** Builds what npm publishes into `outdir` and returns the CLI's path. Requires `bun` on PATH. */
export function buildCli(outdir: string): string {
  execFileSync("bun", [BUILD_SCRIPT, "--outdir", outdir], { stdio: "ignore" });
  return join(outdir, "index.js");
}

/** `bun run --bun` (test:all) puts a `node` that is really Bun first on PATH; leave it out. */
export function pathWithRealNode(): string {
  return (process.env["PATH"] ?? "")
    .split(delimiter)
    .filter((dir) => !dir.includes("bun-node"))
    .join(delimiter);
}
