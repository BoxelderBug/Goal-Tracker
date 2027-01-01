import { GoalPlanning } from "@/components/plan/GoalPlanning";
import { isGoalPlanningTab } from "@/components/plan/goalPlanningTabs";

export default async function GoalPlanningPage({ searchParams }: { searchParams: Promise<{ tab?: string | string[] }> }) {
  const { tab } = await searchParams;
  const initial = isGoalPlanningTab(tab) ? tab : "goals";
  // keyed so following a link to another tab while here switches to it
  return <GoalPlanning key={initial} initialTab={initial} />;
}
