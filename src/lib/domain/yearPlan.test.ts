import { describe, expect, it } from "vitest";
import { newGoal } from "./newGoal";
import {
  defaultPlanYear, isCumulativeGoal, monthPlanKey, plannableGoals, plannedGoalToGoal, quarterMonths, quarterPlanKey,
  readPeriodPlan, suggestedTargets, yearlyPace,
} from "./yearPlan";

describe("yearPlan", () => {
  it("plans next year from October on", () => {
    expect(defaultPlanYear(new Date(2026, 8, 30))).toBe(2026);
    expect(defaultPlanYear(new Date(2026, 9, 1))).toBe(2027);
    expect(defaultPlanYear(new Date(2027, 0, 1))).toBe(2027);
  });

  it("keys and groups months and quarters", () => {
    expect(monthPlanKey(0)).toBe("m01");
    expect(monthPlanKey(11)).toBe("m12");
    expect(quarterPlanKey(3)).toBe("q4");
    expect(quarterMonths(3)).toEqual([9, 10, 11]);
  });

  it("fills in missing plans and fields", () => {
    expect(readPeriodPlan(undefined, "q1")).toEqual({ focus: "", notes: "", items: [] });
    expect(readPeriodPlan({ id: "2027", periods: { q1: { focus: "Base" } } }, "q1")).toEqual({
      focus: "Base", notes: "", items: [],
    });
  });

  it("lists items oldest first and skips remnants of removed ones", () => {
    const items = { "2-b": { text: "second", done: true }, "1-a": { text: "first" }, "3-c": { done: true } };
    expect(readPeriodPlan({ id: "2027", periods: { m01: { items } } }, "m01").items).toEqual([
      { id: "1-a", text: "first", done: false },
      { id: "2-b", text: "second", done: true },
    ]);
  });

  it("leaves out archived and one-off goals", () => {
    const goals = [
      { ...newGoal(), name: "run" },
      { ...newGoal(), name: "old", archived: true },
      { ...newGoal(), name: "trip", goalType: "bucket" as const },
    ];
    expect(plannableGoals(goals).map((g) => g.name)).toEqual(["run"]);
    expect(isCumulativeGoal(goals[0])).toBe(true);
    expect(isCumulativeGoal({ ...goals[0], goalsPlus: { mode: "goalsplus-golf", golfType: "golf" } })).toBe(false);
  });

  it("suggests whole targets and none where the pace is too slow", () => {
    expect(suggestedTargets(500)).toEqual({ monthly: 42, weekly: 10 });
    expect(suggestedTargets(12)).toEqual({ monthly: 1, weekly: 0 });
  });

  it("turns a draft into a tracked goal with the same id and targets", () => {
    const goal = plannedGoalToGoal(
      { id: "p1", year: 2027, name: "Swim", unit: "laps", yearlyGoal: 520, monthlyGoal: 43, weeklyGoal: 10, notes: "why", createdAt: "a" },
      "now",
    );
    expect(goal).toMatchObject({ id: "p1", name: "Swim", unit: "laps", yearlyGoal: 520, monthlyGoal: 43, weeklyGoal: 10, archived: false, createdAt: "now" });
    expect(goal).not.toHaveProperty("notes");
  });

  it("splits a yearly target evenly", () => {
    expect(yearlyPace(520)).toEqual({ perMonth: 43.3, perWeek: 10 });
  });
});
