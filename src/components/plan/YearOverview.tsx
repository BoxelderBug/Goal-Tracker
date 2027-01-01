"use client";

import { useMemo } from "react";
import { orderBy, query, where } from "firebase/firestore";
import type { Entry, YearPlan } from "@/types/models";
import { useUserData } from "@/components/data/UserDataProvider";
import { entriesRepo } from "@/lib/firebase/repos";
import { formatAmount } from "@/lib/domain/format";
import { addAmount } from "@/lib/domain/numbers";
import { getPeriodKey, getYearRange } from "@/lib/domain/periods";
import { getDefaultTargetForPeriod, overrideKey } from "@/lib/domain/targets";
import { isCumulativeGoal, plannableGoals, yearlyPace } from "@/lib/domain/yearPlan";
import { useCollection } from "@/hooks/useCollection";
import { Card, CardTitle } from "@/components/ui/Card";
import { PeriodPlanEditor } from "./PeriodPlanEditor";
import { TargetInput, useTargetOverrides } from "./TargetInput";

export function YearFocus({ year, plan }: { year: number; plan: YearPlan | undefined }) {
  return (
    <Card>
      <CardTitle>What {year} is about</CardTitle>
      <PeriodPlanEditor
        year={year}
        plan={plan}
        periodKey="year"
        name={String(year)}
        focusPlaceholder="A word or a sentence for the year"
        itemPlaceholder="Add something big to get done this year"
        withNotes
      />
    </Card>
  );
}

/** Totals per goal for one year; null when unknown or not started. */
function useYearTotals(year: number): Map<string, number> | null {
  const { uid, entries, windowStartKey } = useUserData();
  const from = `${year}-01-01`;
  const to = `${year}-12-31`;
  const started = year <= new Date().getFullYear();
  // The shared subscription only reaches back about half a year before this one.
  const fetchNeeded = started && from < windowStartKey;
  const older = useCollection<Entry>(
    () =>
      fetchNeeded
        ? query(entriesRepo.ref(uid), where("date", ">=", from), where("date", "<=", to), orderBy("date", "asc"))
        : null,
    [uid, from, to, fetchNeeded],
  );
  const source = fetchNeeded ? older.data : entries;
  const unknown = !started || (fetchNeeded && (older.loading || older.error !== null));
  return useMemo(() => {
    if (unknown) return null;
    const totals = new Map<string, number>();
    for (const e of source) {
      if (e.date < from || e.date > to) continue;
      totals.set(e.trackerId, addAmount(totals.get(e.trackerId) ?? 0, e.amount || 0));
    }
    return totals;
  }, [unknown, source, from, to]);
}

export function YearTargets({ year }: { year: number }) {
  const { goals, settings } = useUserData();
  const overrides = useTargetOverrides();
  const previous = useYearTotals(year - 1);
  const current = useYearTotals(year);
  const range = useMemo(() => getYearRange(new Date(year, 0, 1)), [year]);
  const list = useMemo(() => plannableGoals(goals), [goals]);
  const periodKey = getPeriodKey("year", range);
  const thisYear = new Date().getFullYear();

  return (
    <Card className="flex flex-col gap-3">
      <div>
        <CardTitle className="mb-1">Current goals in {year}</CardTitle>
        <p className="text-sm text-muted">
          Only changes {year}. Blank uses the goal&apos;s usual yearly target.
        </p>
      </div>
      {list.length === 0 ? (
        <p className="text-sm text-muted">No ongoing goals yet. Add one under All goals.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[34rem] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted">
                <th className="py-2 pr-3 font-medium">Goal</th>
                <th className="px-3 py-2 text-right font-medium">{year - 1}{year - 1 === thisYear ? " so far" : ""}</th>
                {year === thisYear ? <th className="px-3 py-2 text-right font-medium">{year} so far</th> : null}
                <th className="px-3 py-2 font-medium">{year} target</th>
                <th className="px-3 py-2 text-right font-medium">Per month</th>
                <th className="py-2 pl-3 text-right font-medium">Per week</th>
              </tr>
            </thead>
            <tbody>
              {list.map((goal) => {
                const key = overrideKey(periodKey, goal.id);
                const fallback = getDefaultTargetForPeriod(goal, "year", range, settings.weekStart);
                const target = overrides[key] ?? fallback;
                const sums = isCumulativeGoal(goal);
                const pace = sums && target > 0 ? yearlyPace(target) : null;
                return (
                  <tr key={goal.id} className="border-b border-border last:border-0">
                    <td className="py-2 pr-3">
                      {goal.name}{goal.unit ? <span className="text-xs text-muted"> {goal.unit}</span> : null}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {sums && previous ? formatAmount(previous.get(goal.id) ?? 0) : "—"}
                    </td>
                    {year === thisYear ? (
                      <td className="px-3 py-2 text-right tabular-nums">
                        {sums && current ? formatAmount(current.get(goal.id) ?? 0) : "—"}
                      </td>
                    ) : null}
                    <td className="px-3 py-2">
                      <TargetInput storageKey={key} defaultTarget={fallback} current={overrides[key]} label={`${goal.name} target for ${year}`} />
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{pace ? formatAmount(pace.perMonth) : "—"}</td>
                    <td className="py-2 pl-3 text-right tabular-nums">{pace ? formatAmount(pace.perWeek) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
