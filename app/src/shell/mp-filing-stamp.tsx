import { useQuery } from "@tanstack/react-query";
import type { ReactElement } from "react";
import { fetchFeedbackIndex } from "../live/feedback";
import type { CardFiling, CardOutcome } from "../live/moneypenny-types";
import { statusWords } from "./feedback-recent";

/**
 * WHERE A FILING'S CARD STANDS, ON THE CARD (#8673; U4 in docs/IA.md §10, "a filing's answer
 * lives away from the conversation that made it"). A member who drafts a filing with Moneypenny
 * could not tell, scrolling back, whether a card was still waiting on their tap or already filed,
 * so they asked whether to file it again. The card now ends with one line that says which:
 *
 * - **Waiting**: no stamp. The card's own consent line ("nothing is filed until you submit it",
 *   #7541) and its Submit / Never mind buttons say it, once — and the consent line stays while her
 *   next line streams and the buttons wait (#8992). Once the tap is gone (a reload drops the
 *   parked draft) the card reads **Not filed**: it never was.
 * - **Filing now**: from the Submit tap until GitHub answers (#8992); a failure gives the card
 *   back its waiting state. A page closed after the POST went out reloads as **Sent**, pointing at
 *   the Journal, since nothing on the device knows whether it landed; one closed before it (the
 *   coach's shaping pass, #9163) reloads as **Not filed**, because nothing was posted.
 * - **Filed as issue #N**: the number links to the issue, and the words after it are the same
 *   status words Profile → Feedback shows (`statusWords`, one table), read live from
 *   `GET /api/feedback`, so the card moves with the issue: waiting, up next, being built, shipped.
 * - **Dropped**: nothing was filed.
 *
 * A shape leads each line (○ not filed, ◌ on its way or sent, ● filed, ✕ dropped) and the words carry the meaning on their
 * own; no hue is used at all (BRAND.md → Accessibility).
 * @category feedback
 */

export function FilingStamp({ filing }: { readonly filing: CardFiling }): ReactElement {
  if (filing.state === "filed") return <FiledStamp number={filing.number} url={filing.url} />;
  if (filing.state === "sent") return <SentStamp />;
  const [mark, words] =
    filing.state === "dropped"
      ? ["✕", "Dropped — nothing was filed"]
      : filing.state === "sending" || filing.state === "preparing"
        ? ["◌", "Filing now — sending it to GitHub"]
        : ["○", "Not filed — this draft was never sent"];
  return (
    <p className="mp-filing" data-state={filing.state}>
      <span className="mp-filing-mark" aria-hidden="true">
        {mark}
      </span>
      {words}
    </p>
  );
}

/** A card saved while its filing was on its way, read back after the page closed (#8992). Nothing
 *  on this device knows whether GitHub took it, so the card points at the list that does. */
function SentStamp(): ReactElement {
  return (
    <p className="mp-filing" data-state="sent">
      <span className="mp-filing-mark" aria-hidden="true">
        ◌
      </span>
      Sent, but the page closed before GitHub answered —{" "}
      <a href="/app/accounts?section=feedback">your Journal</a> shows whether it filed
    </p>
  );
}

/** What a view's, follow-up's or research card's tap did (#9059, the filer's ask on #7541: a
 *  tapped button must show the action went through). Same line, same shapes: ● done, ✕ dropped;
 *  the words are the lane's own, so a covered research ask never reads "asked". */
export function OutcomeStamp({ outcome }: { readonly outcome: CardOutcome }): ReactElement {
  const done = outcome.state === "done";
  return (
    <p className="mp-filing" data-state={done ? "filed" : "dropped"}>
      <span className="mp-filing-mark" aria-hidden="true">
        {done ? "●" : "✕"}
      </span>
      {outcome.words}
    </p>
  );
}

/** A filed card: its issue number as a link, then where that issue stands now. */
function FiledStamp({
  number,
  url,
}: {
  readonly number: number;
  readonly url: string | undefined;
}): ReactElement {
  // The query Profile → Feedback reads: a filing that moves there moves here too.
  const index = useQuery({ queryKey: ["feedback"], queryFn: fetchFeedbackIndex });
  const status = index.data?.recent.find((f) => f.issueNumber === number)?.status;
  const label = `issue #${String(number)}`;
  return (
    <p className="mp-filing" data-state="filed">
      <span className="mp-filing-mark" aria-hidden="true">
        ●
      </span>
      Filed as{" "}
      {url?.startsWith("https://") ? (
        <a href={url} target="_blank" rel="noopener noreferrer">
          {label}
        </a>
      ) : (
        label
      )}
      {status ? <span className="mp-filing-status"> · {statusWords(status)}</span> : null}
    </p>
  );
}
