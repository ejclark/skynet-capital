import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "@rstest/core";
import { postLocal, TURN_CEILING_MS } from "../../scripts/study/world-chat.mjs";
import { MAX_TOOL_ROUNDS } from "../../src/companion/companion-limits.js";
import { openSseStream } from "../../src/server/sse.js";

// A slow turn in a study world (#8425). Production's chat route opens its SSE stream with
// `writeHead` alone, so no byte (not even the headers) leaves before the first frame, and a turn
// with lookups reaches that frame after up to MAX_TOOL_ROUNDS sealed legs of 240 s each. The
// harness used Node's global fetch, whose undici defaults abort at 300 s without headers: the
// exchange was lost and the page never answered. The 300 s repro ran once by hand (PR body);
// these hold the contract at test speed.

const SEALED_LEG_MS = 240_000; // chat-transport.mjs's `timeoutMs` default, per leg

let server: Server | undefined;
afterEach(() => new Promise<void>((done) => (server ? server.close(() => done()) : done())));

/** The route's shape: `openSseStream`, silence for `holdMs`, then her frames. */
function slowRoute(holdMs: number): Promise<string> {
  const route = createServer((req, res) => {
    req.resume();
    openSseStream(res);
    setTimeout(() => {
      res.write('event: delta\ndata: {"text":"late answer"}\n\n');
      res.end("event: done\ndata: {}\n\n");
    }, holdMs);
  });
  server = route;
  return new Promise((ok) =>
    route.listen(0, "127.0.0.1", () => {
      ok(`http://127.0.0.1:${(route.address() as AddressInfo).port}/api/companion/chat`);
    }),
  );
}

describe("a chat turn slower than a fetch would wait", () => {
  it("waits for the turn's own worst case, never fewer legs than the engine may run", () => {
    expect(TURN_CEILING_MS).toBeGreaterThanOrEqual((MAX_TOOL_ROUNDS + 1) * SEALED_LEG_MS);
    expect(TURN_CEILING_MS).toBeGreaterThan(300_000);
  });

  it("reads an answer whose headers come only with its first frame", async () => {
    const url = await slowRoute(400);
    const got = await postLocal(url, { body: "{}" });
    expect(got.status).toBe(200);
    expect(got.contentType).toContain("text/event-stream");
    expect(got.text).toContain("late answer");
  });

  it("gives up only past its own bound, with an error that says so", async () => {
    const url = await slowRoute(2_000);
    await expect(postLocal(url, { body: "{}", timeoutMs: 200 })).rejects.toThrow(
      /no full answer within 200 ms/,
    );
  });
});
