"use client";

import { useMemo, useState } from "react";
import type { YearPlan } from "@/types/models";
import { useUserData } from "@/components/data/UserDataProvider";
import { yearPlansRepo } from "@/lib/firebase/repos";
import { defaultPlanYear } from "@/lib/domain/yearPlan";
import { useCollection } from "@/hooks/useCollection";
import { AiGoalEntry } from "@/components/ai/AiGoalEntry";
import { GoalList } from "@/components/goals/GoalList";
import { QuickEdit } from "@/components/goals/QuickEdit";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Tabs } from "@/components/ui/Tabs";
import { MonthsPlan, QuartersPlan } from "./PeriodCards";
import { PlannedGoals } from "./PlannedGoals";
import { YearFocus, YearTargets } from "./YearOverview";
import { GOAL_PLANNING_TABS, type GoalPlanningTab } from "./goalPlanningTabs";

/** Everything about setting goals, for this year and the ones after it. */
export function GoalPlanning({ initialTab }: { initialTab: GoalPlanningTab }) {
  const { uid } = useUserData();
  const thisYear = new Date().getFullYear();
  const [tab, setTab] = useState(initialTab);
  const [year, setYear] = useState(() => defaultPlanYear(new Date()));
  const { data: plans, loading, error } = useCollection<YearPlan>(() => yearPlansRepo.query(uid), [uid]);
  const plan = useMemo(() => plans.find((p) => p.id === String(year)), [plans, year]);

  const yearly = tab !== "all" && tab !== "quick-edit";
  const usesPlan = yearly && tab !== "goals";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl">Goal planning</h1>
        {yearly ? (
          <div className="flex flex-wrap items-center gap-2">
            {[thisYear, thisYear + 1].map((y) => (
              <Button key={y} size="sm" variant={y === year ? "primary" : "default"} aria-pressed={y === year} onClick={() => setYear(y)}>
                {y === thisYear ? "This year" : "Next year"}
              </Button>
            ))}
            <div className="flex items-center gap-1">
              <Button size="sm" variant="ghost" aria-label="Previous year" onClick={() => setYear(year - 1)}>‹</Button>
              <span className="min-w-14 text-center font-display text-lg" aria-live="polite">{year}</span>
              <Button size="sm" variant="ghost" aria-label="Following year" onClick={() => setYear(year + 1)}>›</Button>
            </div>
          </div>
        ) : null}
      </div>

      <Tabs aria-label="Goal planning section" options={GOAL_PLANNING_TABS} value={tab} onChange={setTab} className="self-start" />

      {tab === "goals" ? (
        <>
          <AiGoalEntry planYear={year} />
          <PlannedGoals key={year} year={year} />
          <YearTargets key={`targets-${year}`} year={year} />
        </>
      ) : null}
      {tab === "all" ? <GoalList /> : null}
      {tab === "quick-edit" ? <QuickEdit /> : null}
      {!usesPlan ? null : error ? (
        <EmptyState>Could not load your plan. Check your connection and reload.</EmptyState>
      ) : loading ? (
        <EmptyState>Loading your plan…</EmptyState>
      ) : tab === "year" ? (
        <YearFocus key={year} year={year} plan={plan} />
      ) : tab === "quarters" ? (
        <QuartersPlan key={year} year={year} plan={plan} />
      ) : (
        <MonthsPlan key={year} year={year} plan={plan} />
      )}
    </div>
  );
}
