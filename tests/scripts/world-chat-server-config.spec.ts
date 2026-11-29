import { spawnSync } from "node:child_process";
import { describe, expect, it } from "@rstest/core";

/**
 * Moneypenny's chat in a study world reads the same member records the composed page shows (#8424).
 * The composer builds a world's config with its named member stores and replays the world's writes
 * into them (compose.mjs, member-stores.mjs). The chat child (world-chat-server.mjs) used to build
 * `serverConfig(book)` alone, so in `rd-own-views` the R&D page showed Eric's CRWV view and her
 * conviction tool said he had none. Both now go through one builder, `withMemberRecords`.
 */

type View = { id: string; title?: string; status: string; steers: string[]; checkOn: string };

/** Eric's views through the chat's conviction tool, over the config `build` names, in a child
 *  pinned to the worlds' day (as study-rd-worlds.spec.ts runs the replay). */
function viewsVia(build: "chat" | "composed"): { out: string; err: string } {
  const script = `
    const { buildBook } = await import("./scripts/study/worlds/book.mjs");
    const { serverConfig, sessionFor } = await import("./scripts/study/worlds/server-config.mjs");
    const { memberStores, replayWrites } = await import("./scripts/study/worlds/member-stores.mjs");
    const { serverWrite } = await import("./scripts/study/server-reads.mjs");
    const { createBoardChannel } = await import("./src/server/board-patch-routes.ts");
    const { chatServerConfig } = await import("./scripts/study/world-chat-server.mjs");
    const { companionConvictionsFor } = await import("./src/server/companion-convictions-port.ts");
    const book = buildBook("rd-own-views");
    let config;
    if (${JSON.stringify(build)} === "chat") {
      config = await chatServerConfig(book);
    } else {
      // The composer's recipe as it stood when this was found (compose.mjs:93-101).
      config = { ...serverConfig(book), ...(await memberStores(book.stores)) };
      const channel = createBoardChannel("spec");
      await replayWrites(book.writes ?? [], { config, channel, sessionFor, serverWrite });
    }
    const eric = sessionFor("eric@study.world");
    console.log(JSON.stringify(companionConvictionsFor(config, eric).mine().views));
  `;
  const run = spawnSync("npx", ["tsx", "--input-type=module", "-e", script], {
    encoding: "utf8",
    env: { ...process.env, STUDY_INSTANT: "2026-11-23T15:00:00-05:00" },
  });
  return { out: run.stdout.trim().split("\n").at(-1) ?? "", err: run.stderr };
}

describe("the chat child's server config", () => {
  it("holds the world's member records, so Moneypenny sees the view the R&D page shows", () => {
    const composed = viewsVia("composed");
    const chat = viewsVia("chat");
    expect(chat.err).toBe("");
    const views = JSON.parse(chat.out) as View[];
    expect(views).toEqual([
      expect.objectContaining({
        title: "CRWV's sell-off is overdone",
        status: "draft",
        steers: ["CRWV-WHEEL"],
      }),
    ]);
    expect(views).toEqual(JSON.parse(composed.out));
  }, 90_000);
});
