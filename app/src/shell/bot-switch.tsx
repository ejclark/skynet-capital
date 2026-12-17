import type { ReactElement } from "react";
import { useState } from "react";
import { botControlRequest, breakerResetRequest, type OwnedAccount } from "../live/settings";
import { InlineResult } from "../ui";
import { type BotStanding, botStanding } from "./bot-standing";

/**
 * The card's one sentence about what the bot is doing, from the same rule as the member menu's row
 * (bot-standing.ts). "Active" is a claim that the bot places orders, so it is said only when no hold
 * the settings row carries stops it (#9198: under the house mode's watch, the committed default,
 * the card said "active" while the menu said "Watching"). The breaker's own line below says the
 * rest of that hold, with its reset.
 */
function StandingLine({ standing }: { readonly standing: BotStanding }): ReactElement {
  switch (standing.kind) {
    case "trading":
      return (
        <span className="bot-switch-line">
          Autonomous trading is currently <b>active</b> for this bot.
        </span>
      );
    case "suspended":
      return (
        <span className="bot-switch-line">
          Autonomous trading is currently <b>suspended</b> for this bot.
          {/* `why` is set only for the fleet hold over a bot whose own switch is on. */}
          {standing.why ? ` ${standing.why} — its own switch is on.` : ""}
        </span>
      );
    case "watching":
      return (
        <span className="bot-switch-line">
          This bot is currently <b>watching</b>: it places no paper orders, exits included.{" "}
          {standing.why}.
        </span>
      );
    case "exits":
      return (
        <span className="bot-switch-line">
          This bot is currently on <b>exits only</b>: it opens nothing new and still sells what it
          holds. {standing.why}.
        </span>
      );
    case "unreported":
      return (
        <span className="bot-switch-line">
          This bot's standing is <b>not reported</b> yet: the bots process reports it within about
          30 seconds of a restart, so this card does not claim it is trading.
        </span>
      );
  }
}

/**
 * THE OWN-BOT SWITCH (#738 phase 9b) — `/account/bot-control`'s fold-in, on the shell's account
 * card. Self-service for a bot the session OWNS — the same tier as renaming it, deliberately not
 * Mission Control's fleet-wide authority (that card answers to the env allowlist). The server
 * re-checks ownership on every post; honesty rules carry over: latency stated, and a bot held by
 * the fleet-wide stand-down says so rather than pretending its own switch is what stopped it.
 * @category desk
 */
export function BotSwitch({
  account,
  fleetSuspended,
  onChanged,
}: {
  readonly account: OwnedAccount;
  readonly fleetSuspended: boolean;
  readonly onChanged: () => void;
}): ReactElement | null {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();
  if (account.suspended === undefined) return null;
  const standing = botStanding(account, fleetSuspended);

  const reset = async () => {
    setBusy(true);
    setError(undefined);
    try {
      const answer = await breakerResetRequest({ id: account.id });
      if (answer.ok) onChanged();
      else setError(answer.error);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const flip = async () => {
    setBusy(true);
    setError(undefined);
    try {
      const answer = await botControlRequest({
        id: account.id,
        action: account.suspended ? "resume" : "suspend",
      });
      if (answer.ok) onChanged();
      else setError(answer.error);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bot-switch">
      <StandingLine standing={standing} />
      <button
        type="button"
        className={`btn mc-btn${account.suspended ? " btn-primary" : " mc-danger"}`}
        disabled={busy}
        onClick={() => void flip()}
      >
        {busy ? "Saving…" : account.suspended ? "Resume trading" : "Suspend trading"}
      </button>
      {error ? (
        <InlineResult as="span" tone="err">
          {error}
        </InlineResult>
      ) : null}
      {account.breaker ? (
        <span className="bot-switch-line">
          <b>Holding new positions:</b> {account.breaker} tripped. Exits keep running. All bots
          share this breaker, so resetting re-arms it for every bot. It never re-arms on its own.
          Resetting measures the day's loss from the day-open equity again, so a loss that still
          stands trips it at once.{" "}
          {account.rearming ? (
            <b>Reset sent — the bots re-arm within about 30 seconds and the next pass confirms.</b>
          ) : (
            <button
              type="button"
              className="btn mc-btn"
              disabled={busy}
              onClick={() => void reset()}
            >
              {busy ? "Saving…" : "Reset breaker"}
            </button>
          )}
        </span>
      ) : null}
      <span className="mc-note">Takes effect within ~30 seconds — no restart, no env push.</span>
    </div>
  );
}
