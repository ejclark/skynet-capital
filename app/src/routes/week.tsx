import { createFileRoute } from "@tanstack/react-router";
import { PageFrame } from "../shell/frame";
import { WeekPlanSection } from "../shell/week-plan";

/**
 * `/week` — the owner's weekly planning page (plan #8677; Eric, 2026-12-15). Its settled home is
 * Who's who's "This week" section (docs/IA.md §8.4); until that ships it stands here, unlinked
 * from the topbar on purpose (§8.4 rule 3: no tile of its own). The server's owner check decides
 * who reads it (`src/server/week-plan-api-routes.ts`); a member sees the refusal in words.
 */
export const Route = createFileRoute("/week")({
  component: () => (
    <PageFrame>
      <WeekPlanSection />
    </PageFrame>
  ),
});
