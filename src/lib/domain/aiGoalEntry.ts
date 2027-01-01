/** Turns Claude's reading of a sentence into checked writes to confirm. Pure. */
import type { Entry, Goal, PlannedGoal } from "@/types/models";
import type { GoalEntryRequest, GoalEntryResult } from "@/lib/ai/goalEntrySchema";
import { createId } from "@/lib/id";
import { isDateKey } from "./dates";
import { formatAmount, isYesNoGoal } from "./format";
import { buildGolfEntry, buildReadingEntry, buildRunningEntry, describeGoalsPlusEntry, runningEntryAmount } from "./goalsplus";
import { newEntry } from "./newEntry";
import { normalizeGoalTargetInt, normalizePositiveAmount } from "./numbers";
import { plannableGoals, plannedGoalToGoal, suggestedTargets } from "./yearPlan";

export type Proposal = { key: string; title: string; detail: string } & (
  | { kind: "entry"; entry: Entry }
  | { kind: "target"; goalId: string; year: number; target: number }
  /** starts being tracked right away */
  | { kind: "goal"; goal: Goal }
  /** waits on Goal planning until its year */
  | { kind: "planned"; planned: PlannedGoal }
);

/** What to call a goal when asking Claude about it. */
export function goalForAi(goal: Goal): GoalEntryRequest["goals"][number] {
  const mode = goal.goalsPlus.mode;
  const kind = mode !== "standard" ? mode.replace("goalsplus-", "") : isYesNoGoal(goal.goalType) ? "yes/no" : "amount";
  return { id: goal.id, name: goal.name, unit: goal.unit, kind };
}

/** The entry to write, or what's missing. */
function buildEntry(goal: Goal, raw: GoalEntryResult["entries"][number], today: string): Entry | string {
  if (!isDateKey(raw.date)) return `${goal.name}: the date wasn't clear.`;
  if (raw.date > today) return `${goal.name}: ${raw.date} hasn't happened yet.`;
  const base = { trackerId: goal.id, date: raw.date, notes: raw.notes.trim() };
  const config = goal.goalsPlus;

  if (config.mode === "goalsplus-running") {
    const distance = raw.running?.distanceMiles ?? 0;
    const durationMinutes = raw.running?.minutes ?? 0;
    if (!(distance > 0) || !(durationMinutes > 0)) return `${goal.name}: a run needs both a distance and a time.`;
    const run = buildRunningEntry({ runningWorkout: raw.running?.workout ?? config.runningWorkout, distance, durationMinutes });
    return newEntry({ ...base, amount: runningEntryAmount(config, run), goalsPlus: run });
  }
  if (config.mode === "goalsplus-reading") {
    if (!raw.book?.title.trim()) return `${goal.name}: which book did you finish?`;
    const { title, author, pages, rating } = raw.book;
    return newEntry({
      ...base,
      amount: 1,
      goalsPlus: buildReadingEntry({ bookTitle: title, author: author ?? "", pages: pages ?? 0, rating: rating ?? 0 }),
    });
  }
  const amount = normalizePositiveAmount(raw.amount, -1);
  if (amount < 0) return `${goal.name}: the amount wasn't clear.`;
  if (config.mode === "goalsplus-golf" || config.mode === "goalsplus-weight") {
    if (amount === 0) return `${goal.name}: the ${config.mode === "goalsplus-golf" ? "score" : "weight"} is missing.`;
    return newEntry({
      ...base,
      amount,
      goalsPlus: config.mode === "goalsplus-golf" ? buildGolfEntry({ golfType: config.golfType, score: amount }) : null,
    });
  }
  return newEntry({ ...base, amount: isYesNoGoal(goal.goalType) ? Math.min(amount, 1) : amount });
}

export function resolveProposals(
  result: GoalEntryResult,
  goals: Goal[],
  today: string,
  nowIso: string,
): { proposals: Proposal[]; unclear: string[] } {
  const proposals: Proposal[] = [];
  const unclear = result.unclear.map((u) => u.trim()).filter(Boolean);
  const active = goals.filter((g) => !g.archived);
  const thisYear = Number(today.slice(0, 4));

  for (const raw of result.entries) {
    const goal = active.find((g) => g.id === raw.goalId);
    if (!goal) {
      unclear.push("Some progress didn't match any of your goals.");
      continue;
    }
    const entry = buildEntry(goal, raw, today);
    if (typeof entry === "string") {
      unclear.push(entry);
      continue;
    }
    const value =
      describeGoalsPlusEntry(entry.goalsPlus) ||
      (isYesNoGoal(goal.goalType) ? (entry.amount ? "Yes" : "No") : `${formatAmount(entry.amount)} ${goal.unit}`.trim());
    proposals.push({
      kind: "entry",
      key: entry.id,
      title: `Log ${goal.name}: ${value}`,
      detail: [entry.date === today ? "Today" : entry.date, entry.notes].filter(Boolean).join(" · "),
      entry,
    });
  }

  for (const raw of result.targets) {
    const goal = plannableGoals(active).find((g) => g.id === raw.goalId);
    const target = normalizePositiveAmount(raw.yearlyTarget, -1);
    if (!goal || target < 0 || !Number.isInteger(raw.year) || raw.year < thisYear) {
      unclear.push(goal ? `${goal.name}: the new target wasn't clear.` : "A target didn't match any of your ongoing goals.");
      continue;
    }
    proposals.push({
      kind: "target",
      key: `target-${goal.id}-${raw.year}`,
      title: `${goal.name}: ${formatAmount(target)} ${goal.unit} in ${raw.year}`.replace(/ {2,}/g, " "),
      detail: `Changes the ${raw.year} target only`,
      goalId: goal.id,
      year: raw.year,
      target,
    });
  }

  for (const raw of result.newGoals) {
    const name = raw.name.trim().slice(0, 200);
    if (!name || !Number.isInteger(raw.year) || raw.year < thisYear) {
      unclear.push(name ? `${name}: which year is it for?` : "A new goal had no name.");
      continue;
    }
    const weekly = raw.weeklyTarget === null ? null : normalizeGoalTargetInt(raw.weeklyTarget);
    const monthly = raw.monthlyTarget === null ? null : normalizeGoalTargetInt(raw.monthlyTarget);
    const yearlyGoal = raw.yearlyTarget !== null ? normalizeGoalTargetInt(raw.yearlyTarget) : monthly !== null ? monthly * 12 : (weekly ?? 0) * 52;
    const suggested = suggestedTargets(yearlyGoal);
    const planned: PlannedGoal = {
      id: createId(),
      year: raw.year,
      name,
      unit: raw.unit.trim().slice(0, 60),
      yearlyGoal,
      monthlyGoal: monthly ?? suggested.monthly,
      weeklyGoal: weekly ?? suggested.weekly,
      notes: raw.notes.trim(),
      createdAt: nowIso,
    };
    const targets = `${planned.yearlyGoal} a year, ${planned.monthlyGoal} a month, ${planned.weeklyGoal} a week`;
    const about = [yearlyGoal > 0 || planned.monthlyGoal > 0 || planned.weeklyGoal > 0 ? `${planned.unit ? `${planned.unit}: ` : ""}${targets}` : "No target yet", planned.notes]
      .filter(Boolean)
      .join(" · ");
    const shared = { key: planned.id, title: `New ${raw.year} goal: ${name}` };
    proposals.push(
      raw.year === thisYear
        ? { ...shared, kind: "goal", detail: `${about} · tracked from now`, goal: plannedGoalToGoal(planned, nowIso) }
        : { ...shared, kind: "planned", detail: `${about} · waits in your ${raw.year} plan`, planned },
    );
  }

  return { proposals, unclear: [...new Set(unclear)] };
}
