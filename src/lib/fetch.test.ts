import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { proxyFetch } from "./fetch.ts";

describe("proxyFetch", () => {
  let server: Server;
  let base: string;

  beforeAll(async () => {
    server = createServer((req, res) => {
      if (req.url === "/empty") {
        res.writeHead(204).end();
        return;
      }
      let body = "";
      req.on("data", (chunk: Buffer) => (body += chunk.toString()));
      req.on("end", () => {
        res.writeHead(req.url === "/denied" ? 400 : 200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            method: req.method,
            type: req.headers["content-type"],
            authorization: req.headers.authorization,
            body,
          }),
        );
      });
    });
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    base = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
  });

  afterAll(() => {
    server.close();
  });

  it("sends a form body unchanged", async () => {
    const res = await proxyFetch(`${base}/`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "a=1&b=%E4%BC%9A",
    });
    expect(res.ok).toBe(true);
    expect(await res.json()).toEqual({
      method: "POST",
      type: "application/x-www-form-urlencoded",
      body: "a=1&b=%E4%BC%9A",
    });
  });

  it("sends the headers of a GET", async () => {
    const res = await proxyFetch(`${base}/`, { headers: { Authorization: "Bearer t" } });
    expect(await res.json()).toMatchObject({ method: "GET", authorization: "Bearer t" });
  });

  it("resolves with ok: false on an error status", async () => {
    const res = await proxyFetch(`${base}/denied`);
    expect(res.ok).toBe(false);
    expect(res.status).toBe(400);
  });

  it("accepts a response without a body", async () => {
    expect((await proxyFetch(`${base}/empty`)).status).toBe(204);
  });

  it("rejects when the connection fails", async () => {
    await expect(proxyFetch("http://127.0.0.1:1/")).rejects.toThrow();
  });
});
