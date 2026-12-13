import { COMPANION_HELP } from "../../src/companion/companion-help.js";
import { COURSES, rankFor, totalPoints } from "../../src/domain/curriculum.js";
import { formatUsd, LEAGUE_STARTING_EQUITY_USD } from "../../src/server/onboarding-gates.js";

/**
 * The help desk is copy the model answers from, so it is only worth having while it agrees with the
 * code the pages render from. These specs hold the numbers it states (ladder points, ranks, the
 * starting line) against their single source, and the paper-only promises it makes to members.
 */

/** The ladder paragraph, the one place every rung and its points are spelled out. */
function ladderParagraph(): string {
  return COMPANION_HELP.split("TRADING PROGRESSION")[1]?.split("\n\n")[0] ?? "";
}

describe("the companion's help desk", () => {
  describe("when a member asks what the app is", () => {
    it("opens as a self-contained help desk that forbids inventing beyond its facts", () => {
      expect(COMPANION_HELP.startsWith("HELP DESK")).toBe(true);
      expect(COMPANION_HELP).toContain("never invent beyond these");
    });

    it("says everything is paper, with honest SIM labels and no real cash", () => {
      expect(COMPANION_HELP).toContain("Alpaca PAPER account");
      expect(COMPANION_HELP).toContain("SIM labels are honest, no real cash moves");
    });

    it("covers each section a member can ask about", () => {
      for (const heading of [
        "WHAT THIS IS:",
        "ONBOARDING",
        "TRADING PROGRESSION",
        "RANKS by points:",
        "PLAYBOOKS",
        "CONVICTIONS",
        "WHERE THINGS LIVE",
        "FEEDBACK:",
      ]) {
        expect(COMPANION_HELP).toContain(heading);
      }
    });
  });

  describe("when a member asks how to connect their account", () => {
    it("names the same starting line the connect gate enforces", () => {
      expect(COMPANION_HELP).toContain(
        `exactly ${formatUsd(LEAGUE_STARTING_EQUITY_USD).replace(/\.00$/, "")}`,
      );
    });

    it("walks the five steps in order, a to e", () => {
      const positions = ["a. Create", "b. Switch", "c. Increase", "d. Generate", "e. Paste"].map(
        (step) => COMPANION_HELP.indexOf(step),
      );
      expect(positions.every((at) => at >= 0)).toBe(true);
      expect([...positions].sort((x, y) => x - y)).toEqual(positions);
    });

    it("tells them to reset the balance BEFORE generating keys", () => {
      expect(COMPANION_HELP).toContain("BEFORE generating keys");
    });

    it("says paper keys start with PK and a live key (AK) is refused", () => {
      expect(COMPANION_HELP).toContain("Paper keys start with PK");
      expect(COMPANION_HELP).toContain("a live key (AK) is refused");
    });

    it("says the secret is shown once and keys are stored encrypted", () => {
      expect(COMPANION_HELP).toContain("shown once");
      expect(COMPANION_HELP).toContain("stored encrypted");
    });

    it("gives the recovery path when the balance check fails", () => {
      expect(COMPANION_HELP).toContain("If the balance check fails");
      expect(COMPANION_HELP).toContain("create a fresh one");
    });
  });

  describe("when a member asks about onboarding points", () => {
    it("states 30 points at 10 a step across three steps", () => {
      expect(COMPANION_HELP).toContain("milestone M·01, 30 points, 10 a step");
      expect(COMPANION_HELP).toContain("three steps");
    });

    it("says typing any message to Moneypenny unlocks the ladder without filing an issue", () => {
      expect(COMPANION_HELP).toContain("That alone unlocks the trading ladder (M·02)");
      expect(COMPANION_HELP).toContain("doesn't need to become a filed issue");
    });

    it("gives the market hours an order fills in", () => {
      expect(COMPANION_HELP).toContain("9:30 AM–4:00 PM ET, Monday–Friday");
    });
  });

  describe("when a member asks about the trading ladder", () => {
    it("states the ladder's total as the curriculum's total", () => {
      expect(COMPANION_HELP).toContain(`(milestone M·02, ${totalPoints()} points)`);
    });

    it("lists every rung with the points the curriculum awards for it, in order", () => {
      const rungs = COURSES.flatMap((course) => course.milestones);
      const rungLine = ladderParagraph().split("proven by fills:")[1]?.split(". ")[0] ?? "";
      const stated = [...rungLine.matchAll(/(\d{3}) [^(]*?\(\+(\d+)\)/g)].map((m) => ({
        code: m[1],
        points: Number(m[2]),
      }));
      expect(stated).toEqual(
        rungs.map((milestone) => ({ code: milestone.tradeType, points: milestone.points })),
      );
    });

    it("warns that the vertical spread cannot be earned yet", () => {
      expect(ladderParagraph()).toContain("401 can open for practice but can't yet be earned");
    });

    it("keeps iron condors and undefined risk off the ladder", () => {
      expect(ladderParagraph()).toContain(
        "Iron condors and anything with undefined risk stay off the ladder",
      );
      expect(ladderParagraph()).toContain("never a rung");
    });

    it("says training wheels lock the ladder until the member has said hello", () => {
      expect(ladderParagraph()).toContain("training wheels on, the ladder is locked");
    });
  });

  describe("when a member asks about ranks", () => {
    const ranksLine = COMPANION_HELP.split("RANKS by points:")[1]?.split("\n")[0] ?? "";
    const stated = [...ranksLine.matchAll(/([A-Z][a-z]+) (\d+)/g)].map((m) => ({
      title: m[1],
      atPoints: Number(m[2]),
    }));

    it("lists the five ranks", () => {
      expect(stated.map((rank) => rank.title)).toEqual([
        "Observer",
        "Apprentice",
        "Trader",
        "Wheeler",
        "Strategist",
      ]);
    });

    it("puts each rank's threshold where the game awards it", () => {
      for (const rank of stated) {
        expect(rankFor(rank.atPoints).title).toBe(rank.title);
        if (rank.atPoints > 0) expect(rankFor(rank.atPoints - 1).title).not.toBe(rank.title);
      }
    });

    it("states the total across the milestones as onboarding plus the ladder", () => {
      expect(ranksLine).toContain(`(${30 + totalPoints()} total across the milestones)`);
    });
  });

  describe("when a member asks about playbooks and convictions", () => {
    it("says playbooks are work in progress and only the member's own confirm fires a ticket", () => {
      expect(COMPANION_HELP).toContain("the member's own confirm is the only thing that fires");
      expect(COMPANION_HELP).toContain("Nothing to do there yet");
    });

    it("says a saved conviction is a draft that steers nothing, and a failed view stops new opens", () => {
      expect(COMPANION_HELP).toContain("Saved, it is a draft that steers nothing");
      expect(COMPANION_HELP).toContain(
        "a failed view stops new opens on every pair it steers (exits keep running)",
      );
    });
  });

  describe("when a member asks where things live", () => {
    it("names the app's main pages", () => {
      for (const page of [
        "Leaderboard",
        "Profile (/accounts",
        "Trade",
        "Activity",
        "Research",
        "Settings",
      ]) {
        expect(COMPANION_HELP).toContain(page);
      }
    });

    it("says the retired learn, onboarding and feedback routes redirect to Profile", () => {
      expect(COMPANION_HELP).toContain("/learn, /onboarding and /feedback still redirect there");
    });
  });

  describe("when a member asks about feedback", () => {
    it("says every filing gets a real answer and nothing queued is a promised date", () => {
      expect(COMPANION_HELP).toContain("every filing gets a real answer");
      expect(COMPANION_HELP).toContain("nothing on it is a promised date");
    });

    it("lists the statuses a filing moves through on Profile → Feedback", () => {
      for (const status of [
        "waiting to be picked",
        "up next",
        "being built",
        "needs your input",
        "shipped",
      ]) {
        expect(COMPANION_HELP).toContain(status);
      }
    });
  });
});
