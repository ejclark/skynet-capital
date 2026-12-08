import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ReactElement } from "react";
import { useEffect, useId, useRef, useState } from "react";
import { fetchDesk } from "../live/desk";
import { closeLabel, closingTap, type HeldContract, heldOnChain } from "../live/held-contracts";
import {
  fetchChain,
  type OptionDraft,
  type OptionPlayCode,
  type PlayInfo,
  reviewOption,
  submitOption,
} from "../live/options";
import type { SentOrder } from "../live/order-receipt";
import { chainTapSide, navForPlay, type PlayCode, rungForChainTap } from "../live/plays";
import { formatExpiration } from "../live/straddle";
import { type ChainPreset, lockedTapNote } from "./chain-section";
import { ChainStraddle } from "./chain-straddle";
import { ExitPlanReceipt, ExitPlanReview } from "./exit-plan-review";
import { LockedPanel } from "./locked-panel";
import { ExpirationField, StrikeField } from "./option-fields";
import { GateAction, type OptionGateState, OptionGateStatus } from "./option-preview";
import { OrderReceipt } from "./order-receipt";
import { QuoteHeader } from "./quote-header";
import { RecentOrdersStrip } from "./recent-orders-strip";
import type { PickedCell } from "./straddle-view";
import { SymbolField } from "./symbol-field";
import { TimeInForceField } from "./tif-field";

/**
 * THE OPTIONS TICKET (#738 phase 10b) — the legacy `/trade` option plays in the shell, on the
 * same merge-box state machine as the share gate: any edit disarms a standing review, and the
 * desk re-checks the live account (and re-resolves the CONTRACT) at submit. The chain guides —
 * expirations and strikes come from the member's own connected account. The five fields below the
 * symbol (Expiration/Strike/Contracts/Order/Limit) are WITHHELD until the chain resolves — no
 * empty, unfillable fields cluttering the first paint (#2017 Phase 0 task 4d). Once a symbol is
 * committed the chain's own answer branches three ways: a genuine dead end (`reason: "no-options"`)
 * stops with just that note, a degraded feed (`"unlinked"`/`"failed"`/unrecognized) falls back to
 * manual entry — same fields as before, plus the explanatory `chainNote` — and a real chain shows
 * the fields driven by live data. A locked rung renders `LockedPanel` (shared with the stock
 * ticket, no self-serve way off the ladder — #1671 decision 1); the server refuses a locked play
 * regardless of what this component shows. Independently, `zeroDte` disables today's expiration
 * while course 501 is locked (#1671 slice 2) — a play can be wide open and still shut out of a
 * same-day expiration.
 *
 * THE CHAIN DRIVES THE FORM (#2017 Phase 0 task 4e, the last of five ticket-hygiene slices): the
 * chain table now renders directly under Expiration, above Strike/Contracts/Order/Limit — where a
 * member reads it before it decides anything, instead of after the fields it fills. It is an
 * ORDINARY block-level sibling between the two `.gate-fields` grids, never a grid item itself
 * (review fix, 2026-09-08): a spanning grid cell inherited the grid's own min-content overflow
 * from `.exp-tabs`'s non-wrapping tab strip and clipped off the phone frame edge
 * (`docs/shots/chain-above-fields/`) — sitting outside the grid entirely sidesteps that instead of
 * patching around it. Every chain cell is clickable (strike, call, and put), and a call/put cell
 * can do more than a strike cell: picking one fills the strike (as always) and, when it's safe,
 * ALSO switches the ticket's Side/Type to match — the target rung is `playForNav({
 * ...navForPlay(play.code), optionType: clickedSide })`, mirroring `ticket-nav.tsx`'s own preset
 * arithmetic. Two things a chain click can change (strike, and — only when unlocked — Side/Type)
 * and one it never can: a locked rung. A not-found target counts as locked too (review fix — a
 * lookup miss used to fall through to `undefined`, which is falsy, i.e. fail OPEN; the check now
 * defaults to locked, `?? true`, so the one job this rule has — never open a door the ladder
 * hasn't — holds even on a target this component can't identify). A locked-target click still
 * fills strike and surfaces a `.tkt-note` saying why the ticket didn't switch (`ticket-nav.tsx`'s
 * own rule: "Locked = visible, disabled, explained… never hidden, never silently dead"). Switching
 * rungs remounts this whole component (`trade.tsx` keys `OptionGate` on `info.code`), so the
 * clicked strike is committed to `?strike=` FIRST (`onStrikeCommit`) and re-seeds through
 * `initialStrike` on the fresh mount, surviving the remount the same way `?symbol=`/
 * `initialSymbol`/`onSymbolCommit` already do — but the two no longer commit on quite the same
 * cadence (review fix): a strike change that STICKS now reaches `onStrikeCommit`, not just a
 * rung-switching pick — a same-rung chain click commits too (immediately, it's a one-shot click),
 * and so does a hand-typed strike, though throttled to blur, the same way `SymbolField` throttles
 * its own typed commits (see `StrikeField`'s `onCommit`), so typing doesn't fire a `navigate()` on
 * every keystroke. A LOCKED-target click is the one pick that still doesn't commit — the rung
 * didn't change, and the strike shown against it is provisional (the note says as much), so `?strike=`
 * stays whatever it already was.
 *
 * THE CELL NAMES THE SIDE (#5166): a bid is a sale and an ask a purchase, so a price-cell pick
 * targets `rungForChainTap` — sell to open at the bid, buy to open at the ask — rather than keeping
 * the ticket's current side, and the limit is the tapped price, not the mid. Same rung → set here.
 * A rung switch remounts this component and the URL carries no limit, so the price goes up to the
 * route first (`onStage`) and comes back down as `preset` on the fresh mount — the same channel the
 * standalone Chain section uses. A "—" cell carries no price, so the mid seed below still applies.
 *
 * HELD POSITIONS ON THE CHAIN (Eric, 2026-09-22): a "C"/"P" badge next to a strike marks a
 * contract the desk already holds at that strike, on the same underlying and expiration this
 * chain shows — the chain table's own `markedStrikes` outline is a different concept (a DRAFT
 * leg not yet submitted, multi-leg only); this is a REAL, filled holding, sourced from the same
 * `["desk", deskId]` query `trade.tsx` already fetches (cache-shared, no extra round trip) and
 * decomposed via `parseOccSymbol`. A successful submit here invalidates that query so a just-
 * filled strike picks up its badge without a reload.
 *
 * THE CHAIN ACCORDION (Eric, 2026-09-22, reversing part of #3407 slice 4b — "is it possible to
 * have that table be expandable in the same form after stock symbol is selected?"): the docked
 * bench used to hide this ticket's own chain table (`hideChain`) in favor of a separate pane
 * beside it — that pane is gone (`trade.tsx`'s `Bench`); this table is inline again, at every
 * width, and now COLLAPSIBLE instead of always-open. `chainOpen` starts open when there's no
 * strike yet (a fresh symbol, nothing picked) and closed when there already is one (a chain-cell
 * pick, or a strike that arrived via `?strike=`) — never derived from `strike` on every render,
 * because a hand-typed strike changes `strike` on every keystroke (`StrikeField`'s `onEdit`) and
 * collapsing mid-type would be exactly the antagonizing behavior Eric asked to avoid. It only
 * closes from the two real "a pick just happened" call sites (`pickStrikeAndCommit`, and the
 * locked-target branch of `onChainCellPick` — a locked pick still fills the strike, so it still
 * reads as a pick), and only reopens from a symbol (re)commit or the collapsed summary's own
 * "Change" control. Collapsed, the summary line is the one honest state readout (strike ·
 * expiration · the seeded/edited premium) rather than a second source of truth for fields already
 * below it.
 *
 * ONE CARD (Eric, 2026-09-22: "instrument, side and type toggle controls should be part of a
 * singular trading form on the same card"): Account/Rung/Instrument-Side-Type used to render as
 * loose siblings above this panel (`trade.tsx`'s `DeskTicket`) — now they arrive as one `header`
 * element and render inside this same `.gate-panel`, above the play name. The Spread instrument
 * segment is gone from that nav (`ticket-nav.tsx`) — a spread is an option construct, not a third
 * instrument alongside Stock/Option, so its own door is the `tkt-spread-cta` note at the end of
 * this form instead (see its own comment, by `spreadPlay`).
 */

/** @category trading */
export function OptionGate({
  deskId,
  play,
  zeroDte,
  initialSymbol,
  onSymbolCommit,
  initialStrike,
  initialExpiration,
  onExpirationCommit,
  onStrikeCommit,
  plays,
  onPreset,
  chartSlot,
  header,
  preset,
  onPresetHandled,
  onStage,
  carriedContracts,
  onContractsCarry,
  onCloseHeld,
}: {
  readonly deskId: string;
  readonly play: PlayInfo;
  /** Course 501's own catalog entry (#1671) — independent of `play`, since a member can have this
   *  rung wide open and still be shut out of a same-day expiration until 501 is earned. Undefined
   *  callers (none today) skip the zero-DTE affordance; the server refuses regardless. */
  readonly zeroDte?: PlayInfo;
  /** `?symbol=` (#2017 cockpit plan) — seeds both the field and the chain fetch on mount, so a
   *  remount (every Instrument/Side switch keys this component fresh) picks the chain back up
   *  immediately instead of waiting for another commit. */
  readonly initialSymbol?: string;
  /** Fires when the symbol field commits, so the route can keep `?symbol=` in sync. */
  readonly onSymbolCommit?: (symbol: string) => void;
  /** `?strike=` (task 4e) — seeds the strike field on mount, so a chain-click rung switch (which
   *  remounts this component) doesn't lose the strike that was just picked. */
  readonly initialStrike?: string;
  /** `?exp=` (#3407, Workbench slice 4a) — the expiration a chain-pane tap or a shared link
   *  named; "" lets the server pick. Committed back through `onExpirationCommit` when the member
   *  changes it here, so the chain pane follows. */
  readonly initialExpiration?: string;
  readonly onExpirationCommit?: (expiration: string) => void;
  /** Fires on every strike change that STICKS (review fix — not just a rung-switching chain pick),
   *  so the route can keep `?strike=` honest: a same-rung or rung-switching chain-cell click calls
   *  it immediately, a hand-typed strike calls it on blur (see `StrikeField`'s `onCommit`). A
   *  locked-target click does NOT call it — the rung stays put, so the strike shown against it is
   *  provisional, not a real change of ticket state. When a click IS switching rungs, this fires
   *  before `onPreset` remounts this component, so the fresh mount finds the strike already in the
   *  URL. */
  readonly onStrikeCommit?: (strike: string) => void;
  /** The full catalog, for the locked-lookup a chain cell pick needs (task 4e) — optional so any
   *  caller that doesn't wire up cell-driven rung switching still degrades safely (see
   *  `onChainCellPick` below). */
  readonly plays?: readonly PlayInfo[];
  /** The same preset handler `TicketNav` already uses to change `?play=` — a chain cell pick calls
   *  it exactly like a nav segment does, only ever for an UNLOCKED target. */
  readonly onPreset?: (code: PlayCode) => void;
  /** Docked only (Eric, 2026-09-22: "the options table needs access to all available screen width
   *  real estate… the bottom part of the trade form… requires little room — appropriate place to
   *  have two columns with the right column being the candlestick chart"): rendered beside the
   *  order-detail block (Strike onward), not the whole ticket — that block is the one part of the
   *  form narrow enough to share a row, and it's the step right before Review, where a member
   *  would actually want Bollinger/RSI in view. The symbol field and the chain above it stay full
   *  width regardless, which is the other half of the ask — see `trade.tsx`'s `Bench`. Undefined
   *  folded (the chart stays its own reachable section there, unchanged) and for every ticket that
   *  isn't this one (`DeskTicket` only forwards it to `OptionGate`). */
  readonly chartSlot?: ReactElement;
  /** Account/Rung/Instrument-Side-Type — one card, not two (Eric, 2026-09-22: "instrument, side
   *  and type toggle controls should be part of a singular trading form on the same card").
   *  Rendered first, above the play name, in both the working panel below and the locked branch. */
  readonly header?: ReactElement;
  /** A chain tap's hand-off from the route (#5166, `ChainPreset`): applied once, when this ticket
   *  is on the rung and strike it names, then reported back through `onPresetHandled`. */
  readonly preset?: ChainPreset;
  readonly onPresetHandled?: () => void;
  /** Hands the route the price of a rung-switching cell pick before `onPreset` remounts this
   *  component, so it survives the remount as `preset`. */
  readonly onStage?: (preset: Omit<ChainPreset, "key">) => void;
  /** The contract count the member typed before a Side or Put/Call flip remounted this ticket. Only
   *  the count travels: the limit re-seeds from the new contract's own chain row, since a put's
   *  premium says nothing about the call's. */
  readonly carriedContracts?: string;
  /** Reports the count on every edit; undefined once an order was sent. */
  readonly onContractsCarry?: (contracts: string | undefined) => void;
  /** Close a contract the desk holds (#7669): the chain's held badge, and a price tap that trades
   *  against a holding, hand the member here instead of opening a second position. The route sends
   *  it to the Orders pane's existing close row (`?manage=`). Omitted, the badge stays a letter. */
  readonly onCloseHeld?: (contract: HeldContract) => void;
}): ReactElement {
  const [symbol, setSymbol] = useState(initialSymbol ?? "");
  const [chainSym, setChainSym] = useState(initialSymbol ?? "");
  const [expiration, setExpiration] = useState(initialExpiration ?? "");
  const [strike, setStrike] = useState(initialStrike ?? "");
  // While DOCKED (slice 4b) this ticket stays mounted when the chain pane beside it writes
  // `?strike=` / `?exp=`, so the seeds above are not enough: follow the route while mounted. A
  // value this ticket committed itself comes back equal and is a no-op, so no loop.
  useEffect(() => {
    if (initialStrike !== undefined && initialStrike !== "") setStrike(initialStrike);
  }, [initialStrike]);
  useEffect(() => {
    if (initialExpiration !== undefined) setExpiration(initialExpiration);
  }, [initialExpiration]);
  /** Bumped on every chain-originated strike pick — flashes the Strike field below (see
   *  `pickStrikeAndCommit`). A counter, not a boolean, so two picks in a row each re-trigger the
   *  flash even if the field never stopped flashing between them. */
  const [strikeFlash, setStrikeFlash] = useState(0);
  /** The chain accordion (see the header comment) — open with nothing picked yet, closed once
   *  something is. Set explicitly at the two "a pick happened" call sites and on a symbol
   *  (re)commit, never derived from `strike` on every render (a hand-typed strike changes it on
   *  every keystroke). */
  const [chainOpen, setChainOpen] = useState(!initialStrike);
  const [contracts, setContracts] = useState(carriedContracts ?? "1");
  const [orderType, setOrderType] = useState<"limit" | "market">("limit");
  const [limitPrice, setLimitPrice] = useState("");
  /** Day unless picked (#3407 P1 slice 4) — the server previews the default it will send. */
  const [timeInForce, setTimeInForce] = useState<"day" | "gtc" | undefined>();
  const [state, setState] = useState<OptionGateState>({ step: "draft" });
  /** Carry or Skip on the review's exit plan (#5709 slice 3) — unpicked on every new review, since
   *  a choice was made against that review's numbers. */
  const [carryPlan, setCarryPlan] = useState<boolean | undefined>();
  /** A locked-target chain-cell click fills strike but can't switch rungs (safety-critical, see the
   *  header comment) — this is the visible explanation the house rule requires ("Locked = visible,
   *  disabled, explained… never hidden, never silently dead", `ticket-nav.tsx`). Cleared on every
   *  other edit path via `edit()` below, so it disappears the moment the member does anything else. */
  const [lockedPickNote, setLockedPickNote] = useState<string | undefined>();
  const symId = useId();
  const expId = useId();
  const strikeId = useId();
  const qtyId = useId();
  const typeId = useId();
  const limitId = useId();

  const optionType = play.optionType ?? "call";
  const chain = useQuery({
    queryKey: ["chain", chainSym, optionType, expiration],
    queryFn: () => fetchChain(chainSym, optionType, expiration || undefined),
    enabled: chainSym !== "",
    // Keep the outgoing expiration's rows on screen while the new one loads (Eric, 2026-09-22:
    // an expiration-tab click used to drop `chainData` for a beat, collapsing the whole chain
    // table — Symbol field and a bare "Looking up options…" line, then a wildly different-height
    // table snapping back in). `chain.isFetching` still flips true/false around the refetch, so a
    // caller that wants a "this is stale" cue can use it — `isPending`/`data === undefined` no
    // longer does, only a genuinely fresh mount does now.
    placeholderData: keepPreviousData,
  });
  const chainData = chain.data && !("chainNote" in chain.data) ? chain.data : undefined;
  const chainNote = chain.data && "chainNote" in chain.data ? chain.data.chainNote : undefined;
  const chainReason = chain.data && "reason" in chain.data ? chain.data.reason : undefined;
  /** One-time correction to the accordion's mount-time guess: an `initialStrike` that arrived via
   *  `?strike=` but isn't a real row on the chain once it resolves (unseedable) is nothing usefully
   *  picked yet — reopen so the member can pick a real one instead of hitting Change first. Runs
   *  once, the first time the chain settles; never again, so a member's own later off-chain typed
   *  strike (a deliberate, valid choice) doesn't get yanked back open mid-edit. */
  const initialStrikeCheckedRef = useRef(false);
  const panelRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (initialStrikeCheckedRef.current || !chainData || !initialStrike) return;
    initialStrikeCheckedRef.current = true;
    if (!chainData.rows.some((r) => String(r.strike) === initialStrike)) setChainOpen(true);
  }, [chainData, initialStrike]);

  const queryClient = useQueryClient();
  /** Same `["desk", deskId]` key `trade.tsx` already fetches with — react-query dedupes, so this
   *  is a cache read in practice, not a second round trip (#3407, review — the held-position
   *  badges below). */
  const desk = useQuery({
    queryKey: ["desk", deskId],
    queryFn: () => fetchDesk(deskId),
    // Gated on a committed symbol, same as the chain query above — nothing to badge before then,
    // and this keeps a fresh, symbol-less mount from firing a fetch nobody asked for yet.
    enabled: deskId !== "" && chainSym !== "",
  });
  /** Which strikes in THIS chain (same underlying, same expiration) the desk already holds a
   *  contract on, and which side — "C", "P", or "C/P" for a strangle on the same strike. Scoped to
   *  the resolved chain's own expiration: a held position on a different expiration never matches
   *  a row this table can even show. Reflects only real, filled holdings (never a draft in
   *  progress) — `submit`'s own `["desk", deskId]` invalidation below is what makes a JUST-filled
   *  position appear here without a reload (Eric, 2026-09-22). */
  const heldBadges = chainData
    ? heldOnChain(desk.data?.desk.positions ?? [], chainSym || symbol, chainData.expiration)
    : new Map<number, readonly HeldContract[]>();

  /** Withhold state (#2017 Phase 0 task 4d): idle → nothing, loading → a note, stopped → a note
   *  (genuine dead end), otherwise (resolved chain, or a degraded/unrecognized answer) → fields. */
  const symbolCommitted = chainSym !== "";
  const chainSettled = chain.data !== undefined;
  const stopped = symbolCommitted && chainSettled && chainReason === "no-options";
  const showFields = symbolCommitted && chainSettled && !stopped;
  const showLoading = symbolCommitted && !chainSettled;

  /** Any edit disarms a standing review — straight back to draft — and clears a standing
   *  locked-pick note (review fix): the note explains one specific click, and any other edit means
   *  the member has moved on from it. */
  const edit = <T,>(set: (v: T) => void) => {
    return (value: T) => {
      set(value);
      setLockedPickNote(undefined);
      setState((s) => (s.step === "reviewed" || s.step === "done" ? { step: "draft" } : s));
    };
  };

  /** Picking a chain strike also seeds the limit premium from the quoted mid — still editable. */
  const pickStrike = (value: string) => {
    edit(setStrike)(value);
    const row = chainData?.rows.find((r) => String(r.strike) === value);
    if (row?.premium !== undefined) setLimitPrice(String(row.premium));
  };

  /** A one-shot chain pick (a table row or cell click, never a keystroke) — sets the strike and
   *  commits it to `?strike=` immediately. The manual `StrikeField` input goes through `pickStrike`
   *  directly instead (see its `onEdit` wiring below) and commits separately, on blur — see the
   *  header comment's note on why the two commit on different cadences. Also bumps `strikeFlash`
   *  (Eric, 2026-09-22's standard-pattern ask) — a chain pick, never a keystroke, flashes the
   *  Strike field below so the click and the field it just filled read as one event. */
  const pickStrikeAndCommit = (value: string) => {
    pickStrike(value);
    onStrikeCommit?.(value);
    setStrikeFlash((n) => n + 1);
    setChainOpen(false);
  };

  /** A call/put chain cell pick (task 4e) — the resolution rule, already decided (see the header
   *  comment): the target rung keeps this ticket's current instrument/side and only flips
   *  `optionType` to the clicked side. Same rung → fill strike and commit it (no rung switch, so no
   *  remount, but `?strike=` still needs to reflect the pick). A different, UNLOCKED rung → commit
   *  the strike to `?strike=` first, then preset the rung (order matters: `onPreset` remounts this
   *  component, so the fresh mount has to find the strike already in the URL). A different, LOCKED
   *  rung — or a target this component can't find in `plays` at all, which fails SAFE (locked), not
   *  open — fills strike LOCALLY only, same as before this pass (no `onStrikeCommit`, no
   *  `onPreset`), but now also surfaces a `.tkt-note` explaining why the ticket stayed put, so the
   *  click is never silently dead. With no `plays`/`onPreset` wired up at all, this degrades to the
   *  same-rung behavior (fill and commit) for every click. */
  const onChainCellPick = (clickedStrike: number, side: "call" | "put", cell?: PickedCell) => {
    setLockedPickNote(undefined);
    // A tap that trades AGAINST a holding is a close, never a second opening (#7669): a held long
    // call's bid used to preset a covered-call SELL TO OPEN on the very contract the member wanted
    // out of, and a bare strike tap on a sell rung still did until #9060. It goes to the existing
    // close row instead, whose review step still stands.
    const closing = onCloseHeld
      ? closingTap(heldBadges.get(clickedStrike), side, chainTapSide(play.code, cell?.price))
      : undefined;
    if (closing && onCloseHeld) {
      onCloseHeld(closing);
      return;
    }
    const value = String(clickedStrike);
    // The tapped bid/ask beats the mid `pickStrike` seeds — that price is what the member chose.
    const pickAtCell = () => {
      pickStrikeAndCommit(value);
      if (cell?.value !== undefined) setLimitPrice(String(cell.value));
    };
    if (!(plays && onPreset)) {
      pickAtCell();
      return;
    }
    const target = rungForChainTap(play.code, side, cell?.price);
    if (target === play.code) {
      pickAtCell();
      return;
    }
    // Safety-critical, fail SAFE: a target this component can't find in `plays` is treated as
    // locked, not unlocked — a lookup miss must never read as "go ahead".
    const targetLocked = plays.find((p) => p.code === target)?.locked ?? true;
    if (targetLocked) {
      // Never widen a locked rung from a chain click. Fill strike only — no onStrikeCommit, no
      // onPreset — but explain why (visible, disabled, explained — never silently dead). Still a
      // chain-originated pick, so it still flashes the field it filled.
      pickStrike(value);
      setStrikeFlash((n) => n + 1);
      setChainOpen(false);
      setLockedPickNote(lockedTapNote(plays.find((p) => p.code === target)?.name, true));
      return;
    }
    onStage?.({
      play: target,
      strike: value,
      ...(cell?.value !== undefined ? { limit: cell.value } : {}),
    });
    onStrikeCommit?.(value);
    onPreset(target);
  };

  /** A strike that arrived before the chain (`?strike=` on mount, or typed ahead of the fetch)
   *  never went through `pickStrike`'s seeding, so the limit stayed empty and the ticket refused
   *  itself (#3407 P0). Seed once the chain resolves, only while the field is still empty — a
   *  member's own premium is never overwritten. */
  const seedRow = chainData?.rows.find((r) => String(r.strike) === strike);
  const seedPremium = seedRow?.premium;
  // biome-ignore lint/correctness/useExhaustiveDependencies: orderType/limitPrice read at fire time on purpose — seeding is one-shot per resolved strike
  useEffect(() => {
    if (seedPremium !== undefined && orderType === "limit" && limitPrice === "") {
      setLimitPrice(String(seedPremium));
    }
  }, [seedPremium, strike]);

  /** A chain tap's hand-off (#5166) — declared AFTER the mid seed on purpose: on a mount where the
   *  chain is already cached both fire in one commit, and the tapped price must be the one that
   *  lands. Applied only on the rung and strike it names (a route update can arrive a render apart
   *  from the URL's); anything else waits, and the route drops it once the rung moves on. */
  // biome-ignore lint/correctness/useExhaustiveDependencies: keyed on the hand-off itself — one application per tap
  useEffect(() => {
    if (!preset || preset.play !== play.code || preset.strike !== (initialStrike ?? "")) return;
    if (preset.limit !== undefined) setLimitPrice(String(preset.limit));
    if (preset.contracts !== undefined) {
      setContracts(String(preset.contracts));
      // Only a suggestion link sets a count (#7547): the member came from her message to look at
      // this ticket, so it comes to them rather than waiting below the page's fold.
      const reduce = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      panelRef.current?.scrollIntoView?.({ block: "start", behavior: reduce ? "auto" : "smooth" });
    }
    setLockedPickNote(preset.note);
    onPresetHandled?.();
  }, [preset?.key, initialStrike, play.code]);

  /** The currently-selected CONTRACT's real OCC symbol (task 3a) — sourced from the matched chain
   *  row, never hand-assembled: `buildOccSymbol` exists server-side/in `option-symbols.ts` for
   *  constructing one from partial state, which is more machinery than this slice needs. Empty
   *  until a chain row actually matches the picked strike, so `RecentOrdersStrip` renders nothing
   *  rather than guessing at a malformed symbol mid-pick. */
  const resolvedOccSymbol =
    chainData?.rows.find((r) => String(r.strike) === strike)?.occSymbol ?? "";

  /** The house's exit plan on the standing review — buying a call only, priced by the server. */
  const reviewedPlan =
    (state.step === "reviewed" || state.step === "submitting") && state.preview.ok
      ? state.preview.exitPlan
      : undefined;

  const draft = (): OptionDraft => ({
    kind: "open",
    participantId: deskId,
    code: play.code as OptionPlayCode,
    underlying: (chainSym || symbol).trim().toUpperCase(),
    contracts: Number(contracts),
    strike: Number(strike),
    expiration: chainData?.expiration ?? expiration,
    orderType,
    ...(orderType === "limit" && limitPrice !== "" ? { limitPrice: Number(limitPrice) } : {}),
    ...(timeInForce ? { timeInForce } : {}),
    ...(carryPlan && reviewedPlan ? { exitPlan: "carry" as const } : {}),
  });

  const review = async () => {
    // The Review button keeps focus on the field under the pointer (`keepFocus`), so a
    // hand-typed strike's blur commit never fires from that click — commit it here instead, the
    // same `?strike=` write the blur would have made.
    if (strike !== "" && strike !== initialStrike) onStrikeCommit?.(strike);
    setCarryPlan(undefined);
    setState({ step: "reviewing" });
    try {
      const { preview } = await reviewOption(draft());
      setState({ step: "reviewed", preview });
    } catch (error) {
      setState({ step: "error", message: String(error) });
    }
  };

  const submit = async () => {
    if (state.step !== "reviewed") return;
    const { preview } = state;
    setState({ step: "submitting", preview });
    try {
      const result = await submitOption(draft());
      if (!result.ok) {
        setState({ step: "done", result });
        return;
      }
      // The receipt states the order as the server reviewed it — its contract, size and price.
      const sent: SentOrder = {
        orderId: result.orderId,
        status: result.status,
        symbol: result.symbol,
        side: preview.side,
        quantity: preview.contracts,
        unit: "contracts",
        intent: preview.positionIntent,
        orderType: preview.orderType,
        ...(preview.limitPrice === undefined ? {} : { limitPrice: preview.limitPrice }),
        timeInForce: result.timeInForce ?? preview.timeInForce,
      };
      setState({ step: "done", result, sent });
      // The sent strike leaves the URL too, so leaving for another pane and coming back finds a
      // clean ticket rather than the old order's strike re-seeded (Eric, 2026-11-06).
      if (initialStrike) onStrikeCommit?.("");
      // A filled open changes the desk's holdings — refetch so a just-filled strike picks up its
      // held badge without a reload (the same refresh pattern `OptionPositionsCard`'s own close
      // flow already uses) — and the order list, so the receipt finds the order at once.
      void queryClient.invalidateQueries({ queryKey: ["desk", deskId] });
      void queryClient.invalidateQueries({ queryKey: ["desk-orders", deskId] });
    } catch (error) {
      setState({ step: "error", message: String(error) });
    }
  };

  /** "New ticket" on the receipt: the order's own entries clear; the symbol and the expiration
   *  are the page's context (they live in the URL), so they stay, and the chain reopens to pick. */
  const newTicket = () => {
    setStrike("");
    setContracts("1");
    setOrderType("limit");
    setLimitPrice("");
    setTimeInForce(undefined);
    setCarryPlan(undefined);
    setLockedPickNote(undefined);
    setChainOpen(true);
    setState({ step: "draft" });
  };
  const sent = state.step === "done" && state.result.ok ? state.sent : undefined;
  useEffect(() => {
    onContractsCarry?.(sent ? undefined : contracts);
  }, [onContractsCarry, sent, contracts]);

  if (play.locked) return <LockedPanel header={header} play={play} />;

  // A limit order with no premium cannot pass its own review (#3407 P0 — the study found the
  // default ticket refused itself: `limit` with an empty price and Review enabled). Withhold
  // Review until the price is there and say why, instead of letting the server say it.
  const limitMissing = orderType === "limit" && limitPrice.trim() === "";
  /** The holding this ticket would trade AGAINST (#9060): a sell rung on a strike the book holds
   *  long, or a buy rung on one it holds short — the same contract, so the order would close it
   *  while calling itself an opening. The chain taps already hand off to the close row; this
   *  catches every other way onto that ticket (the Side control, a shared link), withholding
   *  Review and offering the close in its place. */
  const tradesAgainst =
    onCloseHeld && strike !== ""
      ? closingTap(heldBadges.get(Number(strike)), optionType, navForPlay(play.code).side)
      : undefined;
  const drafted =
    symbol.trim() !== "" && strike !== "" && contracts !== "" && !limitMissing && !tradesAgainst;
  const limitNote =
    limitMissing && symbol.trim() !== "" && strike !== ""
      ? "A limit order needs a premium per share — pick a strike from the chain to seed it from the mid, or type one."
      : undefined;
  /** THE SPREAD CTA (Eric, 2026-09-22: "if a user wants to perform multi-leg/chained trades... they
   *  perform that at the end of filling out the form for the first leg" — replacing the removed
   *  Spread instrument toggle, `ticket-nav.tsx`). Reuses the 401 rung already on the catalog as the
   *  gate — no new milestone: 401 already IS "chain legs into a spread," earned by a first filled
   *  option open like every other rung, so gating this CTA on its own `locked` is the same rule
   *  `TicketNav`'s segments already follow, not a new one. `onPreset("401")` carries `?symbol=`/
   *  `?exp=` forward for free (`trade.tsx`'s handler only ever touches `play`) — `draft-order-
   *  builder.tsx`'s own `initialSymbol`/`initialExpiration` pick them back up on the fresh mount. */
  const spreadPlay = plays?.find((p) => p.code === "401");

  // The expiration picker used to sit in the top fields grid, where `.exp-tabs`'s pill strip only
  // had ~150px to work with — room for a date and a half (Eric, 2026-09-21). It now renders where
  // the chain's own "Chain · SYM · date" eyebrow used to (removed below, redundant once a member
  // has just picked the date themselves), full-width above the table — except when there's no
  // chain to attach it to, where it falls back to the fields grid same as before.
  const expirationField = (
    <div className="field">
      <label htmlFor={expId} id={`${expId}-label`}>
        Expiration
      </label>
      <ExpirationField
        id={expId}
        chainData={chainData}
        value={expiration}
        onEdit={(value) => {
          edit(setExpiration)(value);
          onExpirationCommit?.(value);
        }}
        zeroDteLocked={Boolean(zeroDte?.locked)}
        zeroDteReason={
          zeroDte?.opensAfter
            ? `opens after your first filled ${zeroDte.opensAfter.code} (${zeroDte.opensAfter.name})`
            : undefined
        }
      />
    </div>
  );

  // The order-detail block (Strike onward, through Review) — the one part of the ticket narrow
  // enough to share a row with `chartSlot` (see the prop's own doc comment).
  const orderFields = (
    <>
      {showFields ? (
        <div className="gate-fields tkt-fields">
          <div className="field">
            <label htmlFor={strikeId}>Strike</label>
            <StrikeField
              id={strikeId}
              chainData={chainData}
              value={strike}
              onEdit={pickStrike}
              onCommit={(v) => onStrikeCommit?.(v)}
              flashKey={strikeFlash}
            />
          </div>
          <div className="field">
            <label htmlFor={qtyId}>Contracts (100 shares)</label>
            <input
              id={qtyId}
              type="number"
              min={1}
              step={1}
              inputMode="numeric"
              value={contracts}
              // a seeded amount is replaced by typing, not appended to (change-scenarios round 1)
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => edit(setContracts)(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor={typeId}>Order</label>
            <select
              id={typeId}
              value={orderType}
              onChange={(e) => edit(setOrderType)(e.target.value as "limit" | "market")}
            >
              <option value="limit">Limit</option>
              <option value="market">Market</option>
            </select>
          </div>
          {orderType === "limit" ? (
            <div className="field">
              <label htmlFor={limitId}>Limit /share</label>
              <input
                id={limitId}
                type="number"
                min={0.01}
                step={0.01}
                inputMode="decimal"
                value={limitPrice}
                placeholder="2.50"
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => edit(setLimitPrice)(e.target.value)}
              />
            </div>
          ) : null}
        </div>
      ) : null}
      {showLoading ? <p className="tkt-note">Looking up options for {chainSym}…</p> : null}
      {chainNote ? <p className="tkt-note">{chainNote}</p> : null}
      <TimeInForceField fallback="day" value={timeInForce} onChange={edit(setTimeInForce)} />
      {limitNote ? <p className="tkt-note">{limitNote}</p> : null}

      {/* The who-else-traded row that used to sit here (`WireRow`, #2017 Phase 1 slice 12) is
          retired (Eric, 2026-09-22): it matched by underlying, not by contract, so "Also trading
          NVDA" mixed in stock fills on a form that's explicitly for options. `RecentOrdersStrip`
          withholds rendering until its own symbol is resolved, so mounting it unconditionally
          here is just about not cluttering this JSX. */}
      <RecentOrdersStrip symbol={resolvedOccSymbol} deskId={deskId} />

      <div className="gate" aria-live="polite">
        <OptionGateStatus state={state} />
      </div>
      {reviewedPlan && (state.step === "reviewed" || state.step === "submitting") ? (
        <ExitPlanReview
          plan={reviewedPlan}
          expiration={state.preview.expiration ?? expiration}
          carry={carryPlan}
          onCarry={setCarryPlan}
          disabled={state.step === "submitting"}
        />
      ) : null}
      {tradesAgainst && onCloseHeld ? (
        <p className="tkt-note">
          You already hold this contract, so {tradesAgainst.short ? "buying" : "selling"} it here
          would close your position, not open a new one.{" "}
          <button
            type="button"
            className="tkt-chain-change"
            onClick={() => onCloseHeld(tradesAgainst)}
          >
            {closeLabel(tradesAgainst, chainSym || symbol)}
          </button>
        </p>
      ) : null}
      <GateAction
        // a review that stood before the holding appeared never offers its Submit
        state={tradesAgainst && state.step === "reviewed" ? { step: "draft" } : state}
        drafted={drafted}
        onReview={() => void review()}
        onSubmit={() => void submit()}
        onReset={() => setState({ step: "draft" })}
      />
      {drafted && spreadPlay ? (
        <p className="tkt-note tkt-spread-cta">
          {spreadPlay.locked ? (
            <>
              🔒 Chaining legs into a spread opens at Course 401
              {spreadPlay.opensAfter
                ? ` — after your first filled ${spreadPlay.opensAfter.code} (${spreadPlay.opensAfter.name})`
                : ""}
              .
            </>
          ) : (
            <>
              Trading more than one leg?{" "}
              <button type="button" className="tkt-chain-change" onClick={() => onPreset?.("401")}>
                Build a spread from here →
              </button>
            </>
          )}
        </p>
      ) : null}
    </>
  );
  // A stable wrapper SHAPE regardless of `chartSlot` — only classNames toggle, never the element
  // types or their positions — so a window resized across the bench width (which flips `chartSlot`
  // from undefined to a real element, per `trade.tsx`'s `ticketOwnsChart`) never remounts anything
  // inside `orderFields`. Caught before it shipped: an earlier version picked between a bare
  // Fragment and a nested `<div><div>` depending on `chartSlot`, which is a genuine tree-shape
  // change — React tears down and rebuilds the whole subtree on that kind of swap, silently
  // dropping a REVIEWED order's preview state (the payoff diagram, the estimate) the instant a
  // member's window crossed 1280px mid-review. The file's own doctrine name for this invariant is
  // in `trade.tsx`'s `Bench` doc comment ("ONE TREE for both layouts").
  const orderDetail = (
    <div className={chartSlot ? "tkt-review-split" : undefined}>
      <div className={chartSlot ? "tkt-review-fields" : undefined}>
        {sent && state.step === "done" ? (
          <OrderReceipt deskId={deskId} order={sent} onNewTicket={newTicket}>
            <ExitPlanReceipt result={state.result} />
          </OrderReceipt>
        ) : (
          orderFields
        )}
      </div>
      {chartSlot ? <div className="tkt-review-chart">{chartSlot}</div> : null}
    </div>
  );

  return (
    <section ref={panelRef} className="panel gate-panel" aria-label={play.name}>
      {header}
      <h2 className="panel-title">{play.name}</h2>
      <p className="panel-sub">
        Course {play.code} · {play.gloss}
      </p>
      {/* Duplicates the chain fetch's own spot (StraddleView's "Current price" line, `chain.data.spot`) —
          consolidating the two into one round trip is real scope for the Phase-0 chain-redesign
          slices (#2017 tasks #11-13), not this slice; see docs/IDEAS.md. */}
      {/* One snapshot, two readers (#3299 slice 1): the header reads the quote off the chain answer
          instead of a second `/api/trade/quote` round trip. A degraded chain (unlinked, no options,
          failed) hands the header back its own fetch, so a stock with no listed options still quotes. */}
      <QuoteHeader
        symbol={chainSym}
        provided={
          !symbolCommitted || (chain.data && "chainNote" in chain.data)
            ? undefined
            : (chainData?.quote ?? "pending")
        }
      />
      {/* Sent, the form's entry half steps aside for the receipt below (`order-receipt.tsx`) —
          an order that went out never sits under fields that still hold it. */}
      {sent ? null : (
        <div className="gate-fields tkt-fields">
          <SymbolField
            id={symId}
            label="Symbol"
            value={symbol}
            placeholder="NVDA"
            maxLength={12}
            onChange={edit(setSymbol)}
            onCommit={(s) => {
              // A commit naming the symbol already on the ticket changes nothing, so it must not
              // reopen the chain or clear a locked-pick note (#7955). It arrives late on purpose:
              // the field defers its blur commit until the tap that blurred it has clicked, so a
              // chain tap made with Symbol still focused (typed + Enter) runs its pick FIRST, and
              // this re-commit of the same symbol used to undo that pick's collapse and its note.
              if (s === chainSym) {
                setSymbol(s);
                return;
              }
              edit(setSymbol)(s);
              setChainSym(s);
              setChainOpen(true);
              onSymbolCommit?.(s);
            }}
          />
          {showFields && !chainData ? expirationField : null}
        </div>
      )}
      {/* An ordinary block sibling, NOT a grid item (review fix — see the header comment): a
          full-row grid span inherited the grid's own overflow from `.exp-tabs`'s non-wrapping tab
          strip and clipped off the phone frame. `ChainStraddle`'s own `.straddle-scroll` already
          handles sitting here — it did before this slice moved the chain table up the page too. */}
      {chainData && chainOpen && !sent ? (
        <ChainStraddle
          chainSym={chainSym}
          optionType={optionType}
          chainData={chainData}
          strike={strike}
          expirationField={expirationField}
          heldBadges={heldBadges}
          onCloseHeld={onCloseHeld}
          pending={chain.isFetching}
          // A bare strike tap runs the cell pick's rule with no price (#9060), so a tap on a held
          // strike while on a sell rung hands off to the close like a bid does.
          onPickStrike={(value) => onChainCellPick(Number(value), optionType)}
          onPickSide={onChainCellPick}
        />
      ) : null}
      {chainData && !chainOpen && !sent ? (
        <p className="tkt-chain-summary" aria-live="polite">
          Strike <b>{strike}</b> · {formatExpiration(chainData.expiration)}
          {limitPrice !== "" ? <> · ${limitPrice}</> : null}
          {" · "}
          <button type="button" className="tkt-chain-change" onClick={() => setChainOpen(true)}>
            Change
          </button>
        </p>
      ) : null}
      {lockedPickNote && !sent ? <p className="tkt-note">{lockedPickNote}</p> : null}
      {orderDetail}
    </section>
  );
}
