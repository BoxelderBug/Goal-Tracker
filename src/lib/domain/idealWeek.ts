/** The standing "ideal week" template. Pure: no Firebase/React imports. */
import type { BlockCategory, IdealWeekBlock, ScheduleBlock, WeekStart } from "@/types/models";
import { addDays, getDateKey } from "./dates";
import { getWeekRange } from "./periods";

export const DAY_MINUTES = 24 * 60;
export const WEEK_HOURS = 168;
export const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export const BLOCK_CATEGORIES: { value: BlockCategory; label: string; color: string }[] = [
  { value: "work", label: "Work", color: "var(--chart-1)" },
  { value: "health", label: "Health", color: "var(--chart-2)" },
  { value: "family", label: "Family & friends", color: "var(--chart-3)" },
  { value: "house", label: "House", color: "#a3672f" },
  { value: "fun", label: "Fun", color: "#d84f9f" },
  { value: "learning", label: "Learning", color: "var(--chart-4)" },
  { value: "rest", label: "Sleep & rest", color: "var(--chart-5)" },
  { value: "personal", label: "Personal", color: "var(--chart-6)" },
  { value: "other", label: "Other", color: "var(--muted)" },
];

type Categorized = { category?: BlockCategory; categories?: BlockCategory[] };

/** A block's categories, whether it stores the list, the older single value, or neither. */
export function blockCategories(block: Categorized): BlockCategory[] {
  if (block.categories?.length) return block.categories;
  return block.category ? [block.category] : [];
}

/** Sleep & rest and nothing else. */
export function isSleepBlock(block: Categorized): boolean {
  const categories = blockCategories(block);
  return categories.length > 0 && categories.every((c) => c === "rest");
}

/** Day numbers in the user's display order. */
export function orderedDays(weekStart: WeekStart): number[] {
  return weekStart === "sunday" ? [0, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6, 0];
}

export function toMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

/** "00:00" as an end time is the midnight that closes the day. */
export function endMinutes(time: string): number {
  return toMinutes(time) || DAY_MINUTES;
}

/** Minutes past midnight as HH:MM; the midnight ending the day is "00:00". */
export function minutesToTime(minutes: number): string {
  const m = ((minutes % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

export type TimeSpan = Pick<IdealWeekBlock, "startTime" | "endTime">;

export function blockMinutes(block: TimeSpan): number {
  return Math.max(endMinutes(block.endTime) - toMinutes(block.startTime), 0);
}

export type IdealBlockDraft = Pick<
  IdealWeekBlock,
  "startTime" | "endTime" | "title" | "category" | "categories" | "optional" | "trackerId"
>;

/**
 * The blocks to write for one form save. Each chosen day gets its own block; a
 * time that runs past midnight is split so its second half lands on the next
 * day. When editing, the original keeps its id (moving if its day was
 * unticked) and the other days get copies.
 */
export function buildIdealBlocks(
  draft: IdealBlockDraft,
  days: number[],
  newId: () => string,
  nowIso: string,
  editing?: IdealWeekBlock,
): IdealWeekBlock[] {
  const overnight = endMinutes(draft.endTime) <= toMinutes(draft.startTime);
  const keepDay = editing && (days.includes(editing.day) ? editing.day : days[0]);
  return days.flatMap((day) => {
    const kept = editing && day === keepDay;
    const first: IdealWeekBlock = {
      ...draft,
      id: kept ? editing.id : newId(),
      createdAt: kept ? editing.createdAt : nowIso,
      day,
    };
    if (!overnight) return [first];
    return [
      { ...first, endTime: "00:00" },
      { ...first, id: newId(), createdAt: nowIso, day: (day + 1) % 7, startTime: "00:00" },
    ];
  });
}

export interface PlacedBlock<T extends TimeSpan> {
  block: T;
  /** column within a group of overlapping blocks */
  lane: number;
  lanes: number;
}

/** Lay out one day's blocks, putting overlapping ones side by side. */
export function placeDayBlocks<T extends TimeSpan>(blocks: T[]): PlacedBlock<T>[] {
  const sorted = [...blocks].sort(
    (a, b) => toMinutes(a.startTime) - toMinutes(b.startTime) || blockMinutes(b) - blockMinutes(a),
  );
  const placed: PlacedBlock<T>[] = [];
  let group: PlacedBlock<T>[] = [];
  let laneEnds: number[] = [];
  const closeGroup = () => {
    for (const p of group) p.lanes = laneEnds.length;
    group = [];
    laneEnds = [];
  };
  for (const block of sorted) {
    const start = toMinutes(block.startTime);
    if (laneEnds.every((end) => end <= start)) closeGroup();
    let lane = laneEnds.findIndex((end) => end <= start);
    if (lane < 0) lane = laneEnds.length;
    laneEnds[lane] = endMinutes(block.endTime);
    const p = { block, lane, lanes: 1 };
    group.push(p);
    placed.push(p);
  }
  closeGroup();
  return placed;
}

const DAY_FROM = 6;
const DAY_TO = 22;

/** Hours to draw: 6am–10pm, stretched to fit anything earlier or later. */
export function visibleHours(blocks: TimeSpan[]): { from: number; to: number } {
  let from = DAY_FROM;
  let to = DAY_TO;
  for (const b of blocks) {
    from = Math.min(from, Math.floor(toMinutes(b.startTime) / 60));
    to = Math.max(to, Math.ceil(endMinutes(b.endTime) / 60));
  }
  return { from, to };
}

/**
 * Hours to draw with sleep cropped off both ends. An hour stays when something
 * other than sleep is in it on any day, or when someone is up for part of it.
 * Only days with sleep planned say when that is; with none, it's 6am–10pm.
 */
export function wakingHours(blocks: (TimeSpan & Categorized & { day: number })[]): { from: number; to: number } {
  const overlap = (b: TimeSpan, hour: number) =>
    Math.max(Math.min(endMinutes(b.endTime), (hour + 1) * 60) - Math.max(toMinutes(b.startTime), hour * 60), 0);
  const sleep = blocks.filter(isSleepBlock);
  const awake = blocks.filter((b) => !isSleepBlock(b));
  const sleepDays = [...new Set(sleep.map((b) => b.day))];

  const shown = Array.from({ length: 24 }, (_, hour) => hour).filter((hour) => {
    if (awake.some((b) => overlap(b, hour) > 0)) return true;
    const daytime = hour >= DAY_FROM && hour < DAY_TO;
    if (sleepDays.length === 0) return daytime;
    return sleepDays.some((day) => {
      const asleep = sleep.filter((b) => b.day === day).reduce((sum, b) => sum + overlap(b, hour), 0);
      // 59, since a scheduled night stops at 23:59
      return asleep < 59 && (daytime || asleep > 0);
    });
  });
  return shown.length > 0 ? { from: shown[0], to: shown[shown.length - 1] + 1 } : { from: DAY_FROM, to: DAY_TO };
}

export interface IdealWeekSummary {
  /** hours with something planned; overlapping time counts once */
  plannedHours: number;
  freeHours: number;
  /** hours in optional blocks, already part of plannedHours */
  optionalHours: number;
  /** a block in several categories counts in full under each */
  byCategory: Map<BlockCategory, number>;
  byGoal: Map<string, number>;
}

export function summarizeIdealWeek(blocks: IdealWeekBlock[]): IdealWeekSummary {
  const byCategory = new Map<BlockCategory, number>();
  const byGoal = new Map<string, number>();
  let planned = 0;
  let optionalHours = 0;
  for (let day = 0; day < 7; day += 1) {
    let coveredTo = 0;
    const dayBlocks = blocks
      .filter((b) => b.day === day)
      .sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime));
    for (const b of dayBlocks) {
      const hours = blockMinutes(b) / 60;
      for (const c of blockCategories(b)) byCategory.set(c, (byCategory.get(c) ?? 0) + hours);
      if (b.optional) optionalHours += hours;
      if (b.trackerId) byGoal.set(b.trackerId, (byGoal.get(b.trackerId) ?? 0) + hours);
      const end = endMinutes(b.endTime);
      planned += Math.max(end - Math.max(toMinutes(b.startTime), coveredTo), 0);
      coveredTo = Math.max(coveredTo, end);
    }
  }
  const plannedHours = planned / 60;
  return { plannedHours, freeHours: WEEK_HOURS - plannedHours, optionalHours, byCategory, byGoal };
}

/**
 * Dated schedule blocks for the week containing `date`. Ids are derived from
 * the template block and the date, so adding the same week twice updates it
 * instead of doubling it.
 */
export function idealWeekToSchedule(
  blocks: IdealWeekBlock[],
  date: Date,
  weekStart: WeekStart,
  nowIso: string,
): ScheduleBlock[] {
  const { start } = getWeekRange(date, weekStart);
  return blocks.map((b) => {
    const dateKey = getDateKey(addDays(start, (b.day - start.getDay() + 7) % 7));
    return {
      id: `iw_${dateKey}_${b.id}`,
      trackerId: b.trackerId,
      date: dateKey,
      startTime: b.startTime,
      // Schedule and its calendar export have no notion of "end of day".
      endTime: b.endTime === "00:00" ? "23:59" : b.endTime,
      notes: b.title,
      categories: blockCategories(b),
      optional: b.optional ?? false,
      createdAt: nowIso,
    };
  });
}
