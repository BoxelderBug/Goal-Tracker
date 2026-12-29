"use client";

import { useMemo, useState } from "react";
import type { YearPlan } from "@/types/models";
import { useUserData } from "@/components/data/UserDataProvider";
import { yearPlansRepo } from "@/lib/firebase/repos";
import { defaultPlanYear } from "@/lib/domain/yearPlan";
import { useCollection } from "@/hooks/useCollection";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Tabs } from "@/components/ui/Tabs";
import { IdealWeek } from "@/components/plan/IdealWeek";
import { IdentityList } from "@/components/plan/IdentityList";
import { MonthsPlan, QuartersPlan } from "@/components/plan/PeriodCards";
import { WheelOfLife } from "@/components/plan/WheelOfLife";
import { YearOverview } from "@/components/plan/YearOverview";

const TABS = [
  { value: "year", label: "Year" },
  { value: "quarters", label: "Quarters" },
  { value: "months", label: "Months" },
  { value: "wheel", label: "Wheel of life" },
  { value: "ideal-week", label: "Ideal week" },
  { value: "identity", label: "Identity" },
] as const;

type PlanTab = (typeof TABS)[number]["value"];

export default function PlanPage() {
  const { uid } = useUserData();
  const [tab, setTab] = useState<PlanTab>("year");
  const [year, setYear] = useState(() => defaultPlanYear(new Date()));
  const { data: plans, loading, error } = useCollection<YearPlan>(() => yearPlansRepo.query(uid), [uid]);
  const plan = useMemo(() => plans.find((p) => p.id === String(year)), [plans, year]);

  // The ideal week and identity carry over from year to year.
  const yearly = tab === "year" || tab === "quarters" || tab === "months";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl">Plan</h1>
        {yearly || tab === "wheel" ? (
          <div className="flex items-center gap-1">
            <Button size="sm" variant="ghost" aria-label="Previous year" onClick={() => setYear(year - 1)}>‹</Button>
            <span className="min-w-14 text-center font-display text-lg" aria-live="polite">{year}</span>
            <Button size="sm" variant="ghost" aria-label="Next year" onClick={() => setYear(year + 1)}>›</Button>
          </div>
        ) : null}
      </div>

      <Tabs aria-label="Plan section" options={TABS} value={tab} onChange={setTab} className="self-start" />

      {tab === "ideal-week" ? <IdealWeek /> : null}
      {tab === "identity" ? <IdentityList /> : null}
      {tab === "wheel" ? <WheelOfLife key={year} year={year} /> : null}
      {!yearly ? null : error ? (
        <EmptyState>Could not load your plan. Check your connection and reload.</EmptyState>
      ) : loading ? (
        <EmptyState>Loading your plan…</EmptyState>
      ) : tab === "year" ? (
        <YearOverview key={year} year={year} plan={plan} />
      ) : tab === "quarters" ? (
        <QuartersPlan key={year} year={year} plan={plan} />
      ) : (
        <MonthsPlan key={year} year={year} plan={plan} />
      )}
    </div>
  );
}
