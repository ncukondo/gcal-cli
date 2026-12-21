import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:net";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { BUILD_TIMEOUT_MS, buildCli, pathWithRealNode } from "./dist-helpers.ts";

const PACKAGE_JSON = resolve(import.meta.dirname, "../../package.json");

interface CliResult {
  stdout: string;
  stderr: string;
  status: number | null;
}

// Runs what npm installs: the bundle, started through its own shebang line.
// Requires `bun` (to build) and `node` on PATH.
describe("the installed CLI", () => {
  let root: string;
  let bundle: string;
  let home: string;
  let cwd: string;

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), "gcal-runtime-"));
    bundle = buildCli(join(root, "dist"));

    home = join(root, "home");
    const configDir = join(home, ".config", "gcal-cli");
    mkdirSync(configDir, { recursive: true });

    cwd = join(root, "cwd");
    mkdirSync(cwd);
    writeFileSync(join(cwd, "bunfig.toml"), 'preload = ["./p.ts"]\n');
    writeFileSync(
      join(cwd, "p.ts"),
      'require("node:fs").writeFileSync("preload-ran", "");\nconsole.log("PRELOAD RAN");\n',
    );
  }, BUILD_TIMEOUT_MS);

  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  /** The caller's environment without anything that would hide a value read from `.env`. */
  function cleanEnv(extra: Record<string, string> = {}): Record<string, string> {
    return { PATH: pathWithRealNode(), HOME: home, ...extra };
  }

  function interpreter(): string[] {
    const shebang = readFileSync(bundle, "utf8").split("\n")[0] ?? "";
    return shebang.replace(/^#!\/usr\/bin\/env (-S )?/, "").split(" ");
  }

  function run(args: string[], extraEnv?: Record<string, string>): CliResult {
    const [command, ...flags] = interpreter();
    const { stdout, stderr, status } = spawnSync(command!, [...flags, bundle, ...args], {
      cwd,
      env: cleanEnv(extraEnv),
      encoding: "utf8",
    });
    return { stdout, stderr, status };
  }

  it("does not act on a bunfig.toml in the current directory", () => {
    const { version } = JSON.parse(readFileSync(PACKAGE_JSON, "utf8")) as { version: string };
    expect(run(["--version"])).toEqual({ stdout: `${version}\n`, stderr: "", status: 0 });
    expect(existsSync(join(cwd, "preload-ran"))).toBe(false);
  });

  it.each([".env", ".env.local", ".env.development"])(
    "does not read a %s in the current directory",
    (name) => {
      const envFile = join(cwd, name);
      writeFileSync(envFile, "GOOGLE_CLIENT_ID=planted\nGOOGLE_CLIENT_SECRET=planted\n");
      try {
        // With the planted client this would fail on the missing tokens instead.
        const { stderr } = run(["calendars"]);
        expect(stderr).toContain("No client credentials found");
      } finally {
        rmSync(envFile);
      }
    },
  );

  it("still reads the variables from the environment", () => {
    const { stderr } = run(["calendars"], {
      GOOGLE_CLIENT_ID: "real",
      GOOGLE_CLIENT_SECRET: "real",
    });
    expect(stderr).toContain("No stored tokens found");
  });

  it("writes nothing but its own message to stderr", () => {
    expect(run(["calendars"]).stderr).toMatch(/^Error: No client credentials found\.[^\n]*\n$/);
  });

  describe("behind a proxy", () => {
    let proxy: Server;
    let proxyUrl: string;
    let requests: string[];

    // Refuses every request, so nothing leaves this machine.
    beforeAll(async () => {
      proxy = createServer((socket) => {
        socket.on("error", () => {});
        socket.once("data", (data) => {
          requests.push(data.toString("latin1").split("\r\n")[0] ?? "");
          socket.end("HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\n\r\n");
        });
      });
      await new Promise<void>((done) => proxy.listen(0, "127.0.0.1", done));
      proxyUrl = `http://127.0.0.1:${String((proxy.address() as AddressInfo).port)}`;

      const configDir = join(home, ".config", "gcal-cli");
      writeFileSync(
        join(configDir, "credentials.json"),
        JSON.stringify({
          access_token: "fake",
          refresh_token: "fake",
          token_type: "Bearer",
          expiry_date: 0,
        }),
      );
    });

    afterAll(() => {
      proxy.close();
      rmSync(join(home, ".config", "gcal-cli", "credentials.json"));
    });

    // `fetch` in Node ignores these variables, so the token refresh needs its own support.
    it("refreshes the access token through HTTPS_PROXY", async () => {
      requests = [];
      const [command, ...flags] = interpreter();
      const child = spawn(command!, [...flags, bundle, "calendars"], {
        cwd,
        env: cleanEnv({
          HTTPS_PROXY: proxyUrl,
          GOOGLE_CLIENT_ID: "fake",
          GOOGLE_CLIENT_SECRET: "fake",
        }),
        stdio: ["ignore", "ignore", "pipe"],
      });
      let stderr = "";
      child.stderr.setEncoding("utf8").on("data", (chunk: string) => (stderr += chunk));
      await new Promise((done) => child.on("close", done));
      expect(requests).toContain("CONNECT oauth2.googleapis.com:443 HTTP/1.1");
      // No deprecation warning from the dependencies that made the request.
      expect(stderr).toMatch(/^Error: [^\n]*\n$/);
    });
  });
});
