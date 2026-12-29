import { describe, expect, it } from "vitest";
import type { IdealWeekBlock } from "@/types/models";
import {
  buildIdealBlocks, idealWeekToSchedule, orderedDays, placeDayBlocks, summarizeIdealWeek, visibleHours,
} from "./idealWeek";

const block = (over: Partial<IdealWeekBlock> = {}): IdealWeekBlock => ({
  id: "b1", day: 1, startTime: "09:00", endTime: "10:00", title: "", category: "work",
  trackerId: "", createdAt: "x", ...over,
});
const draft = { startTime: "09:00", endTime: "17:00", title: "Work", category: "work" as const, trackerId: "" };
const ids = () => {
  let n = 0;
  return () => `n${(n += 1)}`;
};

describe("buildIdealBlocks", () => {
  it("makes one block per day", () => {
    const out = buildIdealBlocks(draft, [1, 2, 3], ids(), "now");
    expect(out.map((b) => [b.id, b.day])).toEqual([["n1", 1], ["n2", 2], ["n3", 3]]);
  });

  it("splits a block that runs past midnight, wrapping the week", () => {
    const out = buildIdealBlocks({ ...draft, startTime: "22:30", endTime: "06:30" }, [6], ids(), "now");
    expect(out.map((b) => [b.day, b.startTime, b.endTime])).toEqual([
      [6, "22:30", "00:00"], [0, "00:00", "06:30"],
    ]);
    expect(new Set(out.map((b) => b.id)).size).toBe(2);
  });

  it("treats a midnight end as the end of the day, not a split", () => {
    expect(buildIdealBlocks({ ...draft, startTime: "22:00", endTime: "00:00" }, [2], ids(), "now")).toHaveLength(1);
  });

  it("keeps the edited block's id, moves it, and copies to extra days", () => {
    const editing = block({ day: 1 });
    expect(buildIdealBlocks(draft, [1, 4], ids(), "now", editing).map((b) => [b.id, b.day])).toEqual([["b1", 1], ["n1", 4]]);
    expect(buildIdealBlocks(draft, [4, 5], ids(), "now", editing).map((b) => [b.id, b.day])).toEqual([["b1", 4], ["n1", 5]]);
  });
});

describe("placeDayBlocks", () => {
  it("puts overlaps side by side and lets back-to-back blocks use the full width", () => {
    const out = placeDayBlocks([
      block({ id: "a", startTime: "09:00", endTime: "11:00" }),
      block({ id: "b", startTime: "10:00", endTime: "12:00" }),
      block({ id: "c", startTime: "11:00", endTime: "12:00" }),
      block({ id: "d", startTime: "12:00", endTime: "13:00" }),
    ]);
    expect(out.map((p) => [p.block.id, p.lane, p.lanes])).toEqual([
      ["a", 0, 2], ["b", 1, 2], ["c", 0, 2], ["d", 0, 1],
    ]);
  });
});

describe("summarizeIdealWeek", () => {
  it("counts overlapping time once overall but fully per category and goal", () => {
    const s = summarizeIdealWeek([
      block({ id: "a", startTime: "09:00", endTime: "11:00" }),
      block({ id: "b", startTime: "10:00", endTime: "12:00", category: "health", trackerId: "g" }),
      block({ id: "c", day: 2, startTime: "22:00", endTime: "00:00", category: "rest" }),
    ]);
    expect(s.plannedHours).toBe(5);
    expect(s.freeHours).toBe(163);
    expect(s.byCategory.get("work")).toBe(2);
    expect(s.byGoal.get("g")).toBe(2);
  });
});

describe("week helpers", () => {
  it("orders days by the week-start setting", () => {
    expect(orderedDays("monday")).toEqual([1, 2, 3, 4, 5, 6, 0]);
    expect(orderedDays("sunday")[0]).toBe(0);
  });

  it("stretches the drawn hours to fit", () => {
    expect(visibleHours([])).toEqual({ from: 6, to: 22 });
    expect(visibleHours([block({ startTime: "00:00", endTime: "06:30" }), block({ startTime: "22:00", endTime: "00:00" })])).toEqual({ from: 0, to: 24 });
  });

  it("dates blocks into the chosen week for either week start, with repeatable ids", () => {
    const blocks = [block({ id: "mon", day: 1 }), block({ id: "sun", day: 0, startTime: "23:00", endTime: "00:00" })];
    const wed = new Date(2027, 0, 6);
    const monday = idealWeekToSchedule(blocks, wed, "monday", "now");
    expect(monday.map((b) => b.date)).toEqual(["2027-01-04", "2027-01-10"]);
    expect(monday[1].endTime).toBe("23:59");
    expect(idealWeekToSchedule(blocks, wed, "sunday", "now").map((b) => b.date)).toEqual(["2027-01-04", "2027-01-03"]);
    expect(idealWeekToSchedule(blocks, wed, "monday", "later").map((b) => b.id)).toEqual(monday.map((b) => b.id));
  });
});
