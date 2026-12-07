import { useQuery } from "@tanstack/react-query";
import type { ReactElement } from "react";
import { fetchFeedbackIndex } from "../live/feedback";
import type { CardFiling } from "../live/moneypenny";
import { statusWords } from "./feedback-recent";

/**
 * WHERE A FILING'S CARD STANDS, ON THE CARD (#8673; U4 in docs/IA.md §10, "a filing's answer
 * lives away from the conversation that made it"). A member who drafts a filing with Moneypenny
 * could not tell, scrolling back, whether a card was still waiting on their tap or already filed,
 * so they asked whether to file it again. The card now ends with one line that says which:
 *
 * - **Not filed yet**: the draft waits on the member's tap (or, once the tap is gone after a
 *   reload, "Not filed": it never was).
 * - **Filed as issue #N**: the number links to the issue, and the words after it are the same
 *   status words Profile → Feedback shows (`statusWords`, one table), read live from
 *   `GET /api/feedback`, so the card moves with the issue: waiting, up next, being built, shipped.
 * - **Dropped**: nothing was filed.
 *
 * A shape leads each line (○ waiting, ● filed, ✕ dropped) and the words carry the meaning on their
 * own; no hue is used at all (BRAND.md → Accessibility).
 * @category feedback
 */

export function FilingStamp({
  filing,
  live,
}: {
  readonly filing: CardFiling;
  /** The card's own buttons are showing, so the member's tap can still file it. */
  readonly live: boolean;
}): ReactElement {
  if (filing.state === "filed") return <FiledStamp number={filing.number} url={filing.url} />;
  const [mark, words] =
    filing.state === "dropped"
      ? ["✕", "Dropped — nothing was filed"]
      : live
        ? ["○", "Not filed yet — tap Submit to file it"]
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
