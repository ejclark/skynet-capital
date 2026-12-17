import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { ReactElement } from "react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { DeskPosition } from "../live/desk";
import {
  type BetaWeightedBook,
  fetchOptionPositions,
  type OptionBookGreeks,
  type OptionDraft,
  type OptionPositionRow,
  type OptionPreview,
  reviewOption,
  submitOption,
} from "../live/options";
import { held } from "../live/quantity";
import { money, type TicketResult, tifLabel } from "../live/ticket";
import { InlineResult, signOf } from "../ui";
import { optionCloseWords, sentWords } from "./close-panel";
import { land } from "./landing";
import { RollRow } from "./roll-row";

/**
 * CLOSING FROM THE TICKET (#738 phase 10b) — the capability the legacy blotter's Close posts
 * provided, in the shell: the desk's held option contracts, each with the same review-then-
 * confirm discipline as every order. Direction and size resolve SERVER-side from the live
 * holding (a long closes with a sell, a written contract with a buy), so one button is always
 * the right direction — this component only shows what the desk answered, and its Confirm says
 * that side and count in words ("buy to close 1 contract"), as the desk's close panel does (#5091).
 *
 * LIMIT CLOSE (#3407 P1 slice 3; closes were market-only): each row carries a Market / Limit
 * choice and, on Limit, the premium per share it will accept. Market stays the default the row
 * always had; the rules warn that a limit at the mark is the disciplined habit. Any edit disarms
 * a standing review — the same doctrine as every gate: approval never outlives what it approved.
 *
 * POSITION STATEMENT VOCABULARY (#3407 P2 slice 3; parity study row 10): each row now carries the
 * contract's days to expiry, an in-the-money WORD (never a hue), and its live greeks scaled to the
 * holding, from `/api/trade/option-positions`; the card's foot nets the book and says how much of
 * it the number speaks for. A contract the feed didn't quote shows "greeks —" and is named in the
 * book line — absent, never zero (`greeks-aggregator.ts`).
 *
 * BETA-WEIGHTED (#4327): under the raw book line, the book's delta in SPY terms — SPY shares,
 * dollars, and dollars per 1% SPY move — with the benchmark named in words and each beta's source
 * and as-of beside it. A name with no measured beta is listed un-weighted with its raw delta.
 */

/** "Δ −31 · Γ 2.1 · Θ −6.0 · V 14" — the holding's exposure, or "—" per greek the feed lacked. */
function greeksText(greeks: NonNullable<OptionPositionRow["positionGreeks"]>): string {
  const cell = (label: string, value: number | undefined, digits: number): string =>
    `${label} ${value === undefined ? "—" : value.toFixed(digits)}`;
  return `${cell("Δ", greeks.delta, 0)} · ${cell("Γ", greeks.gamma, 1)} · ${cell("Θ", greeks.theta, 1)} · ${cell("V", greeks.vega, 1)}`;
}

function StatementLine({ row }: { readonly row: OptionPositionRow }): ReactElement {
  const days = Math.ceil(row.daysToExpiry);
  return (
    <span className="tkt-pos-stat">
      <span className="tkt-pos-chip">{days === 0 ? "expires today" : `${days} DTE`}</span>
      {row.inTheMoney !== undefined ? (
        <span className={`tkt-pos-chip${row.inTheMoney ? " tkt-pos-itm" : ""}`}>
          {row.inTheMoney ? "ITM" : "OTM"}
        </span>
      ) : null}
      <span className="num tkt-pos-greeks">
        {row.positionGreeks ? greeksText(row.positionGreeks) : "greeks —"}
      </span>
    </span>
  );
}

function BookLine({
  book,
  representative,
}: {
  readonly book: OptionBookGreeks;
  readonly representative: boolean;
}): ReactElement {
  const figures = `Δ ${book.delta.toFixed(0)} · Γ ${book.gamma.toFixed(1)} · Θ ${book.theta.toFixed(1)} · V ${book.vega.toFixed(1)}`;
  return (
    <p className="tkt-note tkt-book">
      {representative
        ? `Book greeks: ${figures} — all ${book.total} contracts quoted.`
        : book.covered === 0
          ? `Book greeks unavailable — the feed quoted none of ${book.total} contracts.`
          : `Book greeks over ${book.covered} of ${book.total} contracts: ${figures} — not quoted: ${book.uncovered.join(", ")}.`}
    </p>
  );
}

const signed = (n: number, digits = 0): string =>
  `${signOf(n)}${Math.abs(n).toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: digits })}`;
/** "−$549", sign glued to the figure (U+2060) so a wrap never strands the minus. */
const dollars = (n: number): string =>
  `${signOf(n)}\u2060$${Math.abs(n).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;

/** "Sep 29" from YYYY-MM-DD, read as a calendar day (no timezone shift). */
function shortDay(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

/** The book's delta weighted to SPY, the betas behind it, and any name left un-weighted. */
export function betaWeightedLines(
  weighted: BetaWeightedBook | undefined,
  representative: boolean,
): readonly string[] {
  if (!weighted) {
    return ["Not weighted to SPY — SPY's price couldn't be read, so these names stay un-weighted."];
  }
  const lines: string[] = [];
  const names = Object.entries(weighted.weighted);
  if (names.length > 0) {
    const asOfs = [...new Set(names.map(([, b]) => b.asOf))].sort();
    const asOf =
      asOfs.length === 1
        ? shortDay(asOfs[0] ?? "")
        : `${shortDay(asOfs[0] ?? "")}–${shortDay(asOfs.at(-1) ?? "")}`;
    lines.push(
      `${representative ? "" : "Quoted contracts only. "}Weighted to SPY (the S&P 500 fund): ${signed(weighted.delta, 1)} SPY shares ≈\u00a0${dollars(weighted.dollarDelta)} of SPY — about ${dollars(weighted.dollarDelta / 100)} per 1% SPY move.`,
      `Beta vs SPY from a year of daily closes, as of ${asOf}: ${names.map(([u, b]) => `${u} ${b.beta.toFixed(2)}`).join(", ")}.`,
    );
  }
  const raw = Object.entries(weighted.unweighted);
  if (raw.length > 0) {
    lines.push(
      `Not weighted — no measured beta: ${raw.map(([u, d]) => `${u} (raw Δ ${signed(d)})`).join(", ")}.`,
    );
  }
  return lines;
}

type RowState =
  | { readonly step: "idle" }
  | { readonly step: "reviewing" }
  | { readonly step: "reviewed"; readonly preview: OptionPreview }
  | { readonly step: "submitting" }
  | { readonly step: "done"; readonly result: TicketResult }
  | { readonly step: "error"; readonly message: string };

/** A contract the position guidance handed off (#3729): scroll to it, mark it, and — for a roll —
 *  open the Roll row with the suggested target. Nothing is reviewed or sent on arrival. */
export interface PositionFocus {
  readonly occ: string;
  readonly rollTo?: { readonly strike: number; readonly expiration: string };
  /** Which hand-off on this page this is (#8997): a repeat for the same contract is a new one, so
   *  the row re-keys on it and lands again even though the URL did not change. */
  readonly tap?: number;
}

function CloseRow({
  deskId,
  position,
  statement,
  onFilled,
  onBusy,
  focus,
}: {
  readonly deskId: string;
  readonly position: DeskPosition;
  /** The row's Position Statement line, once `/api/trade/option-positions` has answered. */
  readonly statement?: OptionPositionRow;
  readonly onFilled: () => void;
  /** Called with true while this row's close or roll is in flight, false once it isn't (#9027). */
  readonly onBusy: (symbol: string, busy: boolean) => void;
  readonly focus?: PositionFocus;
}): ReactElement {
  const rowRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!focus) return;
    // Next frame: on the docked bench the pane's own scroll-to-pane effect (a parent effect, so
    // it runs after this one) would otherwise win, leaving the member at the pane's top. Then
    // `land` keeps the row centred while the ticket and chart above it finish loading: the row can
    // render before them, and a single scroll left it pushed off screen below them (#5216).
    let undo: (() => void) | undefined;
    const frame = requestAnimationFrame(() => {
      if (rowRef.current) undo = land(rowRef.current);
    });
    return () => {
      cancelAnimationFrame(frame);
      undo?.();
    };
  }, [focus]);
  const [state, setState] = useState<RowState>({ step: "idle" });
  const [orderType, setOrderType] = useState<"market" | "limit">("market");
  // How long a limit close stands (change-scenarios round 2, PM-01: a standing $15 take-profit went
  // out as a day order — the server's default — and the member had to change it in place after).
  const [timeInForce, setTimeInForce] = useState<"day" | "gtc">("day");
  const [limitPrice, setLimitPrice] = useState("");
  // How many contracts to close (change-scenarios OP-02, 2026-11-16: a blind member on a phone who
  // wanted to sell 1 of 2 calls found no count here — this row closed the whole holding, and the
  // count-capable close lives only in the desktop table — so they refused to confirm and gave up).
  // Starts at everything held, so a full close reads exactly as before.
  const heldCount = held(position.quantity).count;
  const [count, setCount] = useState(String(heldCount));
  // The holding can change under an open row (a close elsewhere, a fill): the count follows it, so
  // a stale count never hides its own box or quietly turns a full close into a partial one.
  useEffect(() => {
    setCount(String(heldCount));
  }, [heldCount]);
  const countId = useId();
  const parsedCount = Number(count.trim());
  const partial = Number.isInteger(parsedCount) && parsedCount >= 1 && parsedCount < heldCount;
  // An unreadable holding (count 0) closes bare, as before: the server sizes it from the live account.
  const countValid =
    heldCount === 0 ||
    (Number.isInteger(parsedCount) && parsedCount >= 1 && parsedCount <= heldCount);
  // Roll as one ticket (#3407 P3 slice 3) — a second row under this one, opened on demand.
  const [rolling, setRolling] = useState(focus?.rollTo !== undefined);
  const [rollBusy, setRollBusy] = useState(false);
  // A review or an order in flight, here or in the Roll row: the card keeps this row's key while it
  // lasts, so a repeat hand-off can't remount it idle and drop the answer (#9027).
  const inFlight = state.step === "reviewing" || state.step === "submitting" || rollBusy;
  const symbol = position.symbol;
  useEffect(() => {
    onBusy(symbol, inFlight);
    return () => onBusy(symbol, false);
  }, [onBusy, symbol, inFlight]);
  const priceId = useId();
  const parsedLimit = Number(limitPrice.trim());
  const draft: OptionDraft = {
    kind: "close",
    participantId: deskId,
    occSymbol: position.symbol,
    orderType,
    // Part of the holding names its count; all of it goes bare, as before (#5090: the server sizes
    // a bare close from the live holding, and Confirm names the count the review answered).
    ...(partial ? { contracts: parsedCount } : {}),
    ...(orderType === "limit" && timeInForce === "gtc" ? { timeInForce } : {}),
    ...(orderType === "limit" && limitPrice.trim() !== "" && Number.isFinite(parsedLimit)
      ? { limitPrice: parsedLimit }
      : {}),
  };
  /** Any edit disarms a standing review, straight back to idle. */
  const disarm = () => setState((s) => (s.step === "reviewed" ? { step: "idle" } : s));

  const review = async () => {
    setState({ step: "reviewing" });
    try {
      const { preview } = await reviewOption(draft);
      setState({ step: "reviewed", preview });
    } catch (error) {
      setState({ step: "error", message: String(error) });
    }
  };
  // The review goes bare (the server sizes it from the live holding), but Confirm names the count
  // that review answered and its button read: bare again, the server would close whatever is held
  // when Confirm lands. A holding that shrank in between is then refused, never resized (#5090).
  const confirm = async (contracts: number) => {
    setState({ step: "submitting" });
    try {
      const result = await submitOption({ ...draft, contracts });
      setState({ step: "done", result });
      if (result.ok) onFilled();
    } catch (error) {
      setState({ step: "error", message: String(error) });
    }
  };

  return (
    <>
      <div
        ref={rowRef}
        className={focus ? "tkt-close-row tkt-close-row-focus" : "tkt-close-row"}
        data-focus={focus ? "true" : undefined}
      >
        <span className="tkt-close-main">
          {position.display} <small className="num">{position.symbol}</small>
          {statement ? <StatementLine row={statement} /> : null}
        </span>

        <span className="num">{position.quantity}</span>
        <span className="num">{position.value}</span>
        <span className="tkt-close-how">
          {heldCount > 1 ? (
            <span className="field tkt-close-count">
              <label htmlFor={countId}>Contracts to close</label>
              <input
                id={countId}
                type="number"
                min={1}
                max={heldCount}
                step={1}
                inputMode="numeric"
                value={count}
                disabled={state.step === "submitting" || state.step === "done"}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => {
                  setCount(e.target.value);
                  disarm();
                }}
              />
            </span>
          ) : null}
          <fieldset className="toggle-group tkt-close-type" aria-label="Close order type">
            {(["market", "limit"] as const).map((type) => (
              <button
                key={type}
                type="button"
                aria-pressed={orderType === type}
                disabled={state.step === "submitting" || state.step === "done"}
                onClick={() => {
                  setOrderType(type);
                  disarm();
                }}
              >
                {type === "market" ? "Market" : "Limit"}
              </button>
            ))}
          </fieldset>
          {orderType === "limit" ? (
            <fieldset
              className="toggle-group tkt-close-type"
              aria-label="How long the close stands"
            >
              {(["day", "gtc"] as const).map((tif) => (
                <button
                  key={tif}
                  type="button"
                  aria-pressed={timeInForce === tif}
                  disabled={state.step === "submitting" || state.step === "done"}
                  onClick={() => {
                    setTimeInForce(tif);
                    disarm();
                  }}
                >
                  {tif === "day" ? "Today only" : "Until cancelled"}
                </button>
              ))}
            </fieldset>
          ) : null}
          {orderType === "limit" ? (
            <span className="field tkt-close-price">
              <label htmlFor={priceId} className="visually-hidden">
                Limit price per share
              </label>
              <input
                id={priceId}
                type="number"
                min={0}
                step={0.01}
                inputMode="decimal"
                value={limitPrice}
                placeholder={`≈ ${position.price}`}
                disabled={state.step === "submitting" || state.step === "done"}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => {
                  setLimitPrice(e.target.value);
                  disarm();
                }}
              />
              {/* Said, not only labelled for a screen reader: a blind member read the box as a
                  per-contract price, typed 1500 for $15, and met a $300,000 confirm (PM-01). */}
              <span className="tkt-close-unit" aria-hidden="true">
                per share
              </span>
            </span>
          ) : null}
        </span>
        {state.step === "idle" || state.step === "error" ? (
          <button
            type="button"
            className="btn mc-btn"
            disabled={!countValid}
            onClick={() => void review()}
          >
            {partial ? `Close ${parsedCount} of ${heldCount}…` : "Close…"}
          </button>
        ) : null}
        {!countValid && (state.step === "idle" || state.step === "error") ? (
          <span className="tkt-close-note">Close between 1 and {heldCount} contracts.</span>
        ) : null}
        {state.step === "reviewing" ? <span className="tkt-close-note">reviewing…</span> : null}
        {state.step === "reviewed" ? (
          state.preview.ok ? (
            <button
              type="button"
              className="btn btn-primary mc-btn"
              onClick={() => void confirm(state.preview.contracts)}
            >
              Confirm — {optionCloseWords(state.preview).toLowerCase()}
              {state.preview.orderType === "limit" && state.preview.limitPrice !== undefined
                ? ` · limit ${money(state.preview.limitPrice)}`
                : " · market"}
              {tifLabel(state.preview.timeInForce)
                ? ` · ${tifLabel(state.preview.timeInForce)}`
                : ""}
              {state.preview.estNotional !== undefined
                ? ` · est ${money(state.preview.estNotional)}`
                : ""}
            </button>
          ) : (
            <InlineResult as="span" tone="err" className="tkt-close-note">
              {state.preview.refusals[0]}
            </InlineResult>
          )
        ) : null}
        {state.step === "submitting" ? <span className="tkt-close-note">closing…</span> : null}
        {state.step === "done" ? (
          state.result.ok ? (
            <InlineResult as="span" tone="ok" className="tkt-close-note">
              {sentWords(state.result.status)}
            </InlineResult>
          ) : (
            <InlineResult as="span" tone="err" className="tkt-close-note">
              {state.result.refusals[0]}
            </InlineResult>
          )
        ) : null}
        {state.step === "error" ? (
          <InlineResult as="span" tone="err" className="tkt-close-note">
            {state.message}
          </InlineResult>
        ) : null}
        <button
          type="button"
          className="btn mc-btn"
          aria-expanded={rolling}
          disabled={state.step === "submitting" || state.step === "done"}
          onClick={() => setRolling((open) => !open)}
        >
          Roll…
        </button>
      </div>
      {rolling ? (
        <RollRow
          deskId={deskId}
          position={position}
          onFilled={onFilled}
          onBusy={setRollBusy}
          {...(focus?.rollTo ? { initialTarget: focus.rollTo } : {})}
        />
      ) : null}
    </>
  );
}

/** The desk's held option contracts, or nothing — a desk with no options shows no card.
 *
 *  One exception (#8392): a failed broker read leaves the desk with no rows AND an error, which
 *  is not "no options held" — what it holds is unknown. So a desk carrying `readError` still asks
 *  the route, and when the route answers `read-failed` the card renders with that sentence alone
 *  rather than vanishing as though the account held nothing.
 *
 *  @category trading
 */
export function OptionPositionsCard({
  deskId,
  positions,
  readError,
  focus,
}: {
  readonly deskId: string;
  readonly positions: readonly DeskPosition[];
  /** The desk payload's `error` — set when the account's broker read failed. */
  readonly readError?: string;
  readonly focus?: PositionFocus;
}): ReactElement | null {
  const queryClient = useQueryClient();
  const held = positions.filter((p) => p.isOption);
  const statement = useQuery({
    queryKey: ["option-positions", deskId],
    queryFn: () => fetchOptionPositions(deskId),
    enabled: deskId !== "" && (held.length > 0 || Boolean(readError)),
    staleTime: 30_000,
  });
  // Rows with a review or an order in flight, the key each row mounted under, and the hand-off key
  // the card last saw for it (#9027, #9159). A repeat hand-off re-keys an idle row (#8997) but never
  // a busy one: the remount would drop the in-flight answer and re-enable Close while the first
  // order is still out. And a hand-off that arrived while the row was busy is spent on that row,
  // not deferred: once the order answers, the fill's own refresh (or the 30 s / focus refetch)
  // re-renders this card, and re-keying then would wipe "Sent and filled." or a refusal the
  // member has not read yet. Only a NEW hand-off after the answer re-keys the row back to Close….
  const busyRows = useRef(new Set<string>());
  const rowKeys = useRef(new Map<string, { readonly key: string; readonly seen: string }>());
  const onBusy = useCallback((symbol: string, busy: boolean) => {
    if (busy) busyRows.current.add(symbol);
    else busyRows.current.delete(symbol);
  }, []);
  const rowKey = (symbol: string): string => {
    // Keyed on the hand-off too: docked, this card is already mounted when a new
    // ?manage=&rollTo= arrives, and only a remount re-seeds the row's Roll state. The tap
    // count re-keys a repeat for the same contract (#8997), so a row left on "Sent and
    // filled." comes back to Close… when the member asks to close it again.
    const next =
      focus && focus.occ === symbol
        ? `${symbol}|${focus.rollTo?.expiration ?? ""}:${focus.rollTo?.strike ?? ""}|${focus.tap ?? 0}`
        : symbol;
    const kept = rowKeys.current.get(symbol);
    if (kept !== undefined && (busyRows.current.has(symbol) || kept.seen === next)) {
      if (kept.seen !== next) rowKeys.current.set(symbol, { key: kept.key, seen: next });
      return kept.key;
    }
    rowKeys.current.set(symbol, { key: next, seen: next });
    return next;
  };
  const readFailed =
    statement.data !== undefined &&
    !statement.data.available &&
    statement.data.reason === "read-failed";
  if (held.length === 0) {
    // The live `readError` gates the sentence, not the cached answer alone (#8414): once the read
    // recovers the query is disabled, so a cached `read-failed` would never be refetched away.
    if (!(readError && readFailed)) return null;
    return (
      <section className="panel gate-panel" aria-label="Option positions">
        <h2 className="panel-title">Option positions</h2>
        <p className="tkt-note tkt-book">
          The broker read for this account failed, so any option contracts it holds can't be listed
          right now. They come back on the next read.
        </p>
      </section>
    );
  }
  const rowsBySymbol = new Map(
    (statement.data?.available ? statement.data.rows : []).map((row) => [row.symbol, row]),
  );
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["desk", deskId] });
    void queryClient.invalidateQueries({ queryKey: ["option-positions", deskId] });
  };
  return (
    <section className="panel gate-panel" aria-label="Option positions">
      <h2 className="panel-title">Option positions</h2>
      <p className="panel-sub">
        Held contracts on this account — Close reviews first, and works out the direction from the
        contracts you hold now.
      </p>
      <div className="tkt-close-rows">
        {held.map((position) => (
          <CloseRow
            key={rowKey(position.symbol)}
            deskId={deskId}
            position={position}
            statement={rowsBySymbol.get(position.symbol)}
            onFilled={refresh}
            onBusy={onBusy}
            {...(focus && focus.occ === position.symbol ? { focus } : {})}
          />
        ))}
      </div>
      {readFailed ? (
        <p className="tkt-note tkt-book">
          The broker read for this account failed, so prices, greeks and the book total are missing
          right now. They come back on the next read.
        </p>
      ) : null}
      {statement.data?.available ? (
        <>
          <BookLine book={statement.data.book} representative={statement.data.representative} />
          {statement.data.book.covered > 0
            ? betaWeightedLines(statement.data.betaWeighted, statement.data.representative).map(
                (line) => (
                  <p key={line} className="tkt-note tkt-book tkt-book-beta">
                    {line}
                  </p>
                ),
              )
            : null}
        </>
      ) : null}
    </section>
  );
}
