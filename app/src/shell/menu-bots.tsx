import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { type ReactElement, useState } from "react";
import { fetchControls, postControlAction } from "../live/controls";
import { botControlRequest, fetchSettings, type OwnedAccount } from "../live/settings";
import { InlineResult } from "../ui";

/**
 * YOUR BOTS, IN THE MEMBER MENU (#7673, shape B). On a phone, 4 blind members could not pause a bot
 * or halt the fleet in 13+ steps: both switches sat below the account card in Settings → Account,
 * which is not where Settings opens. A halt is a safety control, so it belongs a breath away. The
 * member menu is the one control on every page's top bar (and stays there in the phone shell,
 * docs/IA.md §8.4 point 1), so it carries the short version:
 *
 *   - pause or resume one of your bots: menu → Suspend on its row (2 taps);
 *   - halt every bot, fleet owner only: menu → Suspend every bot → Yes, suspend all (2 + 1 confirm).
 *
 * Nothing here is a new permission. The rows are `/api/settings`'s accounts, which the server lists
 * for the session's OWN accounts only, and a flip posts to `/api/settings/bot-control`, which checks
 * ownership again. The halt renders only on `/api/controls`' own `owner: true`, and that route
 * checks again. Settings keeps the full switch and the whole Mission Control panel (IA §5.2:
 * "Mission Control never leaves Settings" — the panel; only its one emergency switch is echoed).
 *
 * Halted reads by word and shape, never colour alone (docs/BRAND.md → Accessibility): `● Trading`,
 * `◐ Watching` / `◐ Exits only` (a hold short of a suspend, #8999), `○ Not reported` (#9084) and
 * `■ Suspended`, and the fleet hold heads the block as `■ ALL BOTS SUSPENDED`. The word is the
 * one Settings and Mission Control already use; "Paused" means a playbook that keeps its exits.
 *
 * The reads share the Settings page's query keys, so one flip refreshes both places, and they run
 * only while the menu is open: the bar never fetches a member's accounts on every page load.
 * @category desk
 */

/** The bots this session owns AND can switch: the server sends `suspended` exactly then. */
export function switchableBots(accounts: readonly OwnedAccount[]): readonly OwnedAccount[] {
  return accounts.filter((a) => a.kind === "bot" && a.suspended !== undefined);
}

/**
 * What the row says the bot is doing — the strictest hold wins (#8999). "Trading" is a claim that
 * the bot places orders, so it is said only when nothing holds it: its own suspend or the fleet
 * hold ("Suspended"), its owner's watch only ("Watching", places nothing, exits included), or its
 * owner's stop opening or a tripped breaker ("Exits only", still sells what it holds). The words
 * are the Bots screen's own (src/server/ops-status-service.ts `botStanding`), so the two surfaces
 * never disagree about one bot. The two holds only the bots process knows, the house mode and the
 * readiness gate, ride the settings row as `watching` (#9018), so a house that only watches never
 * reads "Trading" here while the Bots screen says it places nothing. Until the bots process has
 * reported a bot's standing (30 s or more after either process restarts), the row says
 * "Not reported" in the Bots screen's words (#9084): "Trading" is a claim, and nothing backs it yet.
 */
type BotRowState =
  | { readonly kind: "suspended"; readonly why?: string }
  | { readonly kind: "watching"; readonly why: string }
  | { readonly kind: "exits"; readonly why: string }
  | { readonly kind: "unreported"; readonly why: string }
  | { readonly kind: "trading" };

/** The server's words lead lowercase (they follow "watching: " on the Bots screen); a note leads capitalised. */
const sentence = (words: string): string => words.charAt(0).toUpperCase() + words.slice(1);

function botRowState(bot: OwnedAccount, fleetSuspended: boolean): BotRowState {
  if (bot.suspended === true) return { kind: "suspended" };
  if (fleetSuspended) return { kind: "suspended", why: "Held by the fleet-wide suspend" };
  if (bot.watching) return { kind: "watching", why: sentence(bot.watching) };
  if (bot.settings?.watchOnly) return { kind: "watching", why: "Its owner set it to watch only" };
  // The server sends the whole phrase ("the daily-loss breaker", src/alerts/bot-watch.ts), as
  // bot-switch.tsx prints it; wrapping it again doubled the words (#9017).
  if (bot.breaker) return { kind: "exits", why: `Held by ${bot.breaker}` };
  if (bot.settings?.holdOpens) return { kind: "exits", why: "Its owner stopped new positions" };
  if (bot.standingUnreported) return { kind: "unreported", why: "Standing not reported yet" };
  return { kind: "trading" };
}

const MARKS: Record<BotRowState["kind"], { mark: string; word: string; tone: string }> = {
  suspended: { mark: "■", word: "Suspended", tone: "halted" },
  watching: { mark: "◐", word: "Watching", tone: "held" },
  exits: { mark: "◐", word: "Exits only", tone: "held" },
  unreported: { mark: "○", word: "Not reported", tone: "held" },
  trading: { mark: "●", word: "Trading", tone: "on" },
};

function StateMark({ state }: { readonly state: BotRowState }): ReactElement {
  const { mark, word, tone } = MARKS[state.kind];
  return (
    <span className={`mm-bot-state mm-bot-state--${tone}`}>
      <span aria-hidden="true">{mark}</span> {word}
    </span>
  );
}

function BotRow({
  bot,
  fleetSuspended,
  busy,
  onFlip,
}: {
  readonly bot: OwnedAccount;
  readonly fleetSuspended: boolean;
  readonly busy: boolean;
  readonly onFlip: (bot: OwnedAccount) => void;
}): ReactElement {
  const state = botRowState(bot, fleetSuspended);
  return (
    <li className="mm-bot">
      <span className="mm-bot-who">
        <span className="mm-bot-name">{bot.name}</span>
        <StateMark state={state} />
        {state.kind !== "trading" && state.why ? (
          <span className="mm-bot-note">{state.why}</span>
        ) : null}
      </span>
      <button
        type="button"
        className={`btn mm-bot-btn${bot.suspended ? " btn-primary" : " mc-danger"}`}
        disabled={busy}
        aria-label={`${bot.suspended ? "Resume" : "Suspend"} ${bot.name}`}
        onClick={() => onFlip(bot)}
      >
        {busy ? "Saving…" : bot.suspended ? "Resume" : "Suspend"}
      </button>
    </li>
  );
}

/** The fleet owner's halt, with its confirming step; or, while held, the hold said plainly and
 *  where to lift it (lifting is deliberate, so it stays on Mission Control's own panel). */
function FleetHalt({
  allSuspended,
  botCount,
  busy,
  halting,
  onHalt,
  onLeave,
}: {
  readonly allSuspended: boolean;
  readonly botCount: number;
  readonly busy: boolean;
  /** The halt itself is in flight (not a row's flip). */
  readonly halting: boolean;
  readonly onHalt: () => void;
  readonly onLeave: () => void;
}): ReactElement {
  const [confirming, setConfirming] = useState(false);
  if (allSuspended)
    return (
      <div className="mm-fleet mm-fleet--held" role="status">
        <b>
          <span aria-hidden="true">■</span> ALL BOTS SUSPENDED
        </b>
        <Link
          to="/settings"
          search={{ section: "account" }}
          hash="mission-control"
          className="mm-fleet-link"
          onClick={onLeave}
        >
          Lift it in Mission Control ›
        </Link>
      </div>
    );
  if (!confirming)
    return (
      <button
        type="button"
        className="btn mc-danger mm-fleet-btn"
        disabled={busy}
        onClick={() => setConfirming(true)}
      >
        <span aria-hidden="true">■</span> {halting ? "Suspending every bot…" : "Suspend every bot"}
      </button>
    );
  return (
    <fieldset className="mm-fleet" aria-label="Confirm suspending every bot">
      <p className="mm-fleet-q">
        Suspend all {botCount === 1 ? "1 bot" : `${botCount} bots`} in the league? Each stands down
        within ~30 seconds.
      </p>
      <div className="mm-fleet-actions">
        <button
          type="button"
          className="btn mc-danger"
          disabled={busy}
          onClick={() => {
            setConfirming(false);
            onHalt();
          }}
        >
          Yes, suspend all
        </button>
        <button type="button" className="btn" disabled={busy} onClick={() => setConfirming(false)}>
          Cancel
        </button>
      </div>
    </fieldset>
  );
}

/** The block itself — nothing at all for a member who owns no switchable bot and runs no fleet. */
export function MenuBots({ onLeave }: { readonly onLeave: () => void }): ReactElement | null {
  const queryClient = useQueryClient();
  const settings = useQuery({ queryKey: ["settings"], queryFn: fetchSettings });
  const controls = useQuery({ queryKey: ["controls"], queryFn: fetchControls });
  const [busy, setBusy] = useState<string | undefined>();
  const [note, setNote] = useState<{ ok: boolean; message: string } | undefined>();

  const bots = switchableBots(settings.data?.accounts ?? []);
  const fleet = controls.data?.owner ? controls.data.fleet : undefined;
  if (settings.isPending) return <p className="mm-bots-note">Checking your bots…</p>;
  if (settings.isError && !fleet)
    return (
      <p className="mm-bots-note">Couldn't read your bots just now. Settings has the switch.</p>
    );
  if (bots.length === 0 && !fleet) return null;

  const run = async (key: string, act: () => Promise<{ ok: boolean; message: string }>) => {
    setBusy(key);
    setNote(undefined);
    try {
      const answer = await act();
      if (!answer.ok) setNote(answer);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["settings"] }),
        queryClient.invalidateQueries({ queryKey: ["controls"] }),
      ]);
    } catch (err) {
      setNote({ ok: false, message: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(undefined);
    }
  };

  const flip = (bot: OwnedAccount) =>
    void run(bot.id, async () => {
      const answer = await botControlRequest({
        id: bot.id,
        action: bot.suspended ? "resume" : "suspend",
      });
      return answer.ok ? { ok: true, message: "" } : { ok: false, message: answer.error };
    });

  return (
    <section className="mm-bots" aria-label="Your bots">
      <p className="mm-bots-eyebrow">Your bots</p>
      {fleet ? (
        <FleetHalt
          allSuspended={fleet.allSuspended}
          botCount={fleet.bots.length}
          busy={busy !== undefined}
          halting={busy === "suspend-all"}
          onHalt={() => void run("suspend-all", () => postControlAction("suspend-all"))}
          onLeave={onLeave}
        />
      ) : null}
      {bots.length > 0 ? (
        <ul className="mm-bot-list">
          {bots.map((bot) => (
            <BotRow
              key={bot.id}
              bot={bot}
              fleetSuspended={settings.data?.fleetSuspended === true}
              busy={busy === bot.id}
              onFlip={flip}
            />
          ))}
        </ul>
      ) : null}
      {note && !note.ok ? <InlineResult tone="err">{note.message}</InlineResult> : null}
      <p className="mm-bots-note">Takes effect within ~30 seconds.</p>
    </section>
  );
}
