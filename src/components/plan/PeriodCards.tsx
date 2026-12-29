"use client";

import { useMemo, useState } from "react";
import type { YearPlan } from "@/types/models";
import { useUserData } from "@/components/data/UserDataProvider";
import { getMonthRange, getPeriodKey } from "@/lib/domain/periods";
import { getDefaultTargetForPeriod, overrideKey } from "@/lib/domain/targets";
import { MONTH_NAMES, monthPlanKey, plannableGoals, quarterMonths, quarterPlanKey, readPeriodPlan } from "@/lib/domain/yearPlan";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardTitle } from "@/components/ui/Card";
import { PeriodPlanEditor } from "./PeriodPlanEditor";
import { TargetInput, useTargetOverrides } from "./TargetInput";

interface Props {
  year: number;
  plan: YearPlan | undefined;
}

export function QuartersPlan({ year, plan }: Props) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {[0, 1, 2, 3].map((q) => {
        const months = quarterMonths(q);
        return (
          <Card key={q} className="flex flex-col gap-3">
            <CardTitle className="mb-0">
              Q{q + 1} <span className="text-sm font-normal text-muted">{MONTH_NAMES[months[0]]} – {MONTH_NAMES[months[2]]}</span>
            </CardTitle>
            <PeriodPlanEditor year={year} plan={plan} periodKey={quarterPlanKey(q)} name={`Q${q + 1}`} withNotes />
            <dl className="flex flex-col gap-1 border-t border-border pt-3 text-sm">
              {months.map((m) => (
                <div key={m} className="flex gap-3">
                  <dt className="w-20 shrink-0 text-muted">{MONTH_NAMES[m]}</dt>
                  <dd className="min-w-0 break-words">{readPeriodPlan(plan, monthPlanKey(m)).focus || <span className="text-muted">No focus yet</span>}</dd>
                </div>
              ))}
            </dl>
          </Card>
        );
      })}
    </div>
  );
}

export function MonthsPlan({ year, plan }: Props) {
  const overrides = useTargetOverrides();
  const now = new Date();
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {MONTH_NAMES.map((name, m) => {
        const quarter = Math.floor(m / 3);
        const quarterFocus = readPeriodPlan(plan, quarterPlanKey(quarter)).focus;
        return (
          <Card key={name} className="flex flex-col gap-3">
            <div>
              <CardTitle className="mb-0 flex items-center gap-2">
                {name}
                {now.getFullYear() === year && now.getMonth() === m ? <Badge tone="accent">This month</Badge> : null}
              </CardTitle>
              <p className="break-words text-xs text-muted">Q{quarter + 1}{quarterFocus ? `: ${quarterFocus}` : ""}</p>
            </div>
            <PeriodPlanEditor year={year} plan={plan} periodKey={monthPlanKey(m)} name={name} />
            <MonthTargets year={year} month={m} overrides={overrides} />
          </Card>
        );
      })}
    </div>
  );
}

function MonthTargets({ year, month, overrides }: { year: number; month: number; overrides: Record<string, number> }) {
  const { goals, settings } = useUserData();
  const [open, setOpen] = useState(false);
  const range = useMemo(() => getMonthRange(new Date(year, month, 1)), [year, month]);
  const list = useMemo(() => plannableGoals(goals), [goals]);
  const periodKey = getPeriodKey("month", range);
  const changed = list.filter((g) => overrides[overrideKey(periodKey, g.id)] !== undefined).length;
  if (list.length === 0) return null;

  return (
    <div className="mt-auto flex flex-col gap-2 border-t border-border pt-3">
      <Button size="sm" variant="ghost" className="-ml-2.5 self-start" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "Hide goal targets" : "Goal targets"}{changed > 0 ? ` (${changed} changed)` : ""}
      </Button>
      {open ? (
        <>
          <p className="text-xs text-muted">Only changes this month. Blank uses the goal&apos;s usual target.</p>
          <ul className="flex flex-col gap-2">
            {list.map((goal) => {
              const key = overrideKey(periodKey, goal.id);
              return (
                <li key={goal.id} className="flex items-center justify-between gap-2 text-sm">
                  <span className="min-w-0 break-words">
                    {goal.name}{goal.unit ? <span className="text-xs text-muted"> {goal.unit}</span> : null}
                  </span>
                  <TargetInput
                    storageKey={key}
                    defaultTarget={getDefaultTargetForPeriod(goal, "month", range, settings.weekStart)}
                    current={overrides[key]}
                    label={`${goal.name} target for ${MONTH_NAMES[month]} ${year}`}
                  />
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
    </div>
  );
}
