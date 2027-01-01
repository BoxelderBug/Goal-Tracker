"use client";

import { useState } from "react";
import { defaultPlanYear } from "@/lib/domain/yearPlan";
import { Button } from "@/components/ui/Button";
import { Tabs } from "@/components/ui/Tabs";
import { IdealWeek } from "@/components/plan/IdealWeek";
import { IdentityList } from "@/components/plan/IdentityList";
import { Routines } from "@/components/plan/Routines";
import { WheelOfLife } from "@/components/plan/WheelOfLife";

const TABS = [
  { value: "ideal-week", label: "Ideal week" },
  { value: "routines", label: "Routines" },
  { value: "identity", label: "Identity" },
  { value: "wheel", label: "Wheel of life" },
] as const;

type PlanTab = (typeof TABS)[number]["value"];

/** How you want to live. Goals and targets are on Goal planning. */
export default function PlanPage() {
  const [tab, setTab] = useState<PlanTab>("ideal-week");
  const [year, setYear] = useState(() => defaultPlanYear(new Date()));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl">Plan</h1>
        {/* everything else here carries over from year to year */}
        {tab === "wheel" ? (
          <div className="flex items-center gap-1">
            <Button size="sm" variant="ghost" aria-label="Previous year" onClick={() => setYear(year - 1)}>‹</Button>
            <span className="min-w-14 text-center font-display text-lg" aria-live="polite">{year}</span>
            <Button size="sm" variant="ghost" aria-label="Next year" onClick={() => setYear(year + 1)}>›</Button>
          </div>
        ) : null}
      </div>

      <Tabs aria-label="Plan section" options={TABS} value={tab} onChange={setTab} className="self-start" />

      {tab === "ideal-week" ? <IdealWeek /> : null}
      {tab === "routines" ? <Routines /> : null}
      {tab === "identity" ? <IdentityList /> : null}
      {tab === "wheel" ? <WheelOfLife key={year} year={year} /> : null}
    </div>
  );
}
