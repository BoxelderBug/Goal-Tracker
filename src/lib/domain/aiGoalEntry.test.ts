import { describe, expect, it } from "vitest";
import type { Goal } from "@/types/models";
import type { GoalEntryResult } from "@/lib/ai/goalEntrySchema";
import { resolveProposals } from "./aiGoalEntry";
import { newGoal } from "./newGoal";

const goal = (over: Partial<Goal>): Goal => ({ ...newGoal(), ...over });
const goals = [
  goal({ id: "pages", name: "Read", unit: "pages" }),
  goal({ id: "run", name: "Run", unit: "miles", goalsPlus: { mode: "goalsplus-running", runningWorkout: "easy", workSpeed: 0, recoverySpeed: 0 } }),
  goal({ id: "old", name: "Old", archived: true }),
];
const empty: GoalEntryResult = { entries: [], targets: [], newGoals: [], unclear: [] };
const entry = (over: Partial<GoalEntryResult["entries"][number]>): GoalEntryResult["entries"][number] => ({
  goalId: "pages", date: "2026-12-30", amount: 30, notes: "", running: null, book: null, ...over,
});
const resolve = (r: Partial<GoalEntryResult>) => resolveProposals({ ...empty, ...r }, goals, "2026-12-31", "now");

describe("resolveProposals", () => {
  it("builds entries, with run details on running goals", () => {
    const { proposals, unclear } = resolve({
      entries: [entry({}), entry({ goalId: "run", amount: 4, running: { distanceMiles: 4, minutes: 36, workout: null } })],
    });
    expect(unclear).toEqual([]);
    expect(proposals.map((p) => p.kind === "entry" && [p.entry.trackerId, p.entry.date, p.entry.amount])).toEqual([
      ["pages", "2026-12-30", 30], ["run", "2026-12-30", 4],
    ]);
    expect(proposals[1].kind === "entry" && proposals[1].entry.goalsPlus).toMatchObject({ paceMinutesPerMile: 9, runningWorkout: "easy" });
  });

  it("explains instead of writing when a goal is unknown or archived, the date is ahead, or a run has no time", () => {
    const { proposals, unclear } = resolve({
      entries: [
        entry({ goalId: "nope" }), entry({ goalId: "old" }), entry({ date: "2027-01-02" }), entry({ date: "soon" }),
        entry({ amount: -3 }), entry({ goalId: "run", running: { distanceMiles: 4, minutes: 0, workout: null } }),
      ],
    });
    expect(proposals).toEqual([]);
    expect(unclear).toHaveLength(5); // the two unmatched goals share one message
  });

  it("tracks this year's new goals now and holds later ones in the plan, filling in targets", () => {
    const base = { unit: "laps", yearlyTarget: null, monthlyTarget: null, weeklyTarget: null, notes: "" };
    const { proposals } = resolve({
      newGoals: [{ ...base, name: "Swim", year: 2026, yearlyTarget: 520 }, { ...base, name: "Row", year: 2027, weeklyTarget: 3 }],
    });
    expect(proposals[0]).toMatchObject({ kind: "goal", goal: { name: "Swim", yearlyGoal: 520, monthlyGoal: 43, weeklyGoal: 10 } });
    expect(proposals[1]).toMatchObject({ kind: "planned", planned: { year: 2027, yearlyGoal: 156, monthlyGoal: 13, weeklyGoal: 3 } });
  });

  it("only retargets ongoing goals, this year or later", () => {
    const { proposals, unclear } = resolve({
      targets: [{ goalId: "pages", year: 2027, yearlyTarget: 9000 }, { goalId: "pages", year: 2025, yearlyTarget: 1 }, { goalId: "old", year: 2027, yearlyTarget: 1 }],
    });
    expect(proposals).toHaveLength(1);
    expect(proposals[0]).toMatchObject({ kind: "target", goalId: "pages", year: 2027, target: 9000 });
    expect(unclear).toHaveLength(2);
  });
});
