/** Year / quarter / month planning. Pure: no Firebase/React imports. */
import type { Goal, PeriodPlan, PlanPeriodKey, PlannedGoal, YearPlan } from "@/types/models";
import { newGoal } from "./newGoal";

export const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** From October on, planning is about next year; before that, this one. */
export function defaultPlanYear(now: Date): number {
  return now.getMonth() >= 9 ? now.getFullYear() + 1 : now.getFullYear();
}

/** month is 0–11 */
export function monthPlanKey(month: number): PlanPeriodKey {
  return `m${String(month + 1).padStart(2, "0")}`;
}

/** quarter is 0–3 */
export function quarterPlanKey(quarter: number): PlanPeriodKey {
  return `q${quarter + 1}`;
}

export function quarterMonths(quarter: number): number[] {
  return [0, 1, 2].map((i) => quarter * 3 + i);
}

/** A period's plan with every absent field filled in. */
export function readPeriodPlan(plan: YearPlan | undefined, key: PlanPeriodKey): PeriodPlan {
  const stored = plan?.periods?.[key];
  return {
    focus: stored?.focus ?? "",
    notes: stored?.notes ?? "",
    // ids start with their creation time, so this is the order they were added;
    // a text-less item is a tick that landed after another device removed it
    items: Object.entries(stored?.items ?? {})
      .filter(([, item]) => item.text)
      .map(([id, item]) => ({ id, text: item.text ?? "", done: item.done ?? false }))
      .sort((a, b) => a.id.localeCompare(b.id)),
  };
}

/** Goals that recur across a year (one-off and deadline goals don't). */
export function plannableGoals(goals: Goal[]): Goal[] {
  const oneOff = new Set(["bucket", "term", "week-term", "month-term"]);
  return goals.filter((g) => !g.archived && !oneOff.has(g.goalType));
}

/** Weights and golf scores aren't running totals, so sums and pace mean nothing. */
export function isCumulativeGoal(goal: Goal): boolean {
  return goal.goalsPlus.mode !== "goalsplus-weight" && goal.goalsPlus.mode !== "goalsplus-golf";
}

/** Even split of a yearly target. */
export function yearlyPace(target: number): { perMonth: number; perWeek: number } {
  const round = (n: number) => Math.round(n * 10) / 10;
  return { perMonth: round(target / 12), perWeek: round(target / 52) };
}

/** Whole-number targets to offer from a yearly one; 0 = too small for that period. */
export function suggestedTargets(yearly: number): { monthly: number; weekly: number } {
  return { monthly: Math.round(yearly / 12), weekly: Math.round(yearly / 52) };
}

/** The real goal a draft turns into. Same id, so starting it twice is harmless. */
export function plannedGoalToGoal(planned: PlannedGoal, nowIso: string): Goal {
  const { id, name, unit, yearlyGoal, monthlyGoal, weeklyGoal } = planned;
  return { ...newGoal(), id, name, unit, yearlyGoal, monthlyGoal, weeklyGoal, createdAt: nowIso };
}
