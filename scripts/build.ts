/**
 * Bundles the CLI into dist/ (or `--outdir <dir>`).
 *
 * The entry point's `#!/usr/bin/env node` shebang is carried over to the bundle
 * and decides what runs the installed CLI. It must not be `bun`: that reads
 * `bunfig.toml` and `.env` from the folder the user happens to be in. A `bun`
 * shebang also makes the bundler add a `// @bun` pragma, which garbles
 * non-ASCII text (#77).
 */
import { parseArgs } from "node:util";
import { join } from "node:path";

const { values } = parseArgs({ options: { outdir: { type: "string", default: "dist" } } });

const result = await Bun.build({
  entrypoints: [join(import.meta.dir, "../src/index.ts")],
  outdir: values.outdir,
  target: "node",
});
if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}
