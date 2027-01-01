export const GOAL_PLANNING_TABS = [
  { value: "goals", label: "Goals" },
  { value: "year", label: "Year" },
  { value: "quarters", label: "Quarters" },
  { value: "months", label: "Months" },
  { value: "all", label: "All goals" },
  { value: "quick-edit", label: "Quick edit" },
] as const;

export type GoalPlanningTab = (typeof GOAL_PLANNING_TABS)[number]["value"];

export function isGoalPlanningTab(value: unknown): value is GoalPlanningTab {
  return GOAL_PLANNING_TABS.some((t) => t.value === value);
}
