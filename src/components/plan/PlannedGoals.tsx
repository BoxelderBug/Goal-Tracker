"use client";

import { useState, type FormEvent } from "react";
import { where } from "firebase/firestore";
import type { PlannedGoal } from "@/types/models";
import { useUserData } from "@/components/data/UserDataProvider";
import { goalsRepo, plannedGoalsRepo } from "@/lib/firebase/repos";
import { formatAmount } from "@/lib/domain/format";
import { normalizeGoalTargetInt } from "@/lib/domain/numbers";
import { plannedGoalToGoal, suggestedTargets } from "@/lib/domain/yearPlan";
import { useCollection } from "@/hooks/useCollection";
import { createId } from "@/lib/id";
import { Button } from "@/components/ui/Button";
import { Card, CardTitle } from "@/components/ui/Card";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { Field } from "@/components/ui/Field";
import { Input, Textarea } from "@/components/ui/Input";
import { toast } from "@/components/ui/Toaster";

type Fields = Omit<PlannedGoal, "id" | "year" | "createdAt">;

/** Goals drafted for a year. Nothing else in the app sees one until it's started. */
export function PlannedGoals({ year }: { year: number }) {
  const { uid, goals } = useUserData();
  const confirm = useConfirm();
  const { data, loading, error } = useCollection<PlannedGoal>(
    () => plannedGoalsRepo.query(uid, where("year", "==", year)),
    [uid, year],
  );
  // "new" = the add form, otherwise the id of the draft being edited
  const [open, setOpen] = useState<string | null>(null);

  // A started draft lives on as a goal with the same id.
  const drafts = data
    .filter((p) => !goals.some((g) => g.id === p.id))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  function save(item: PlannedGoal) {
    plannedGoalsRepo.set(uid, item).catch(() => toast.error("Could not save the goal"));
    setOpen(null);
  }

  async function start(item: PlannedGoal) {
    const ok = await confirm({
      title: `Start tracking "${item.name}"?`,
      message: "It becomes a regular goal and shows up on your other pages from today.",
      confirmLabel: "Start tracking",
    });
    if (!ok) return;
    try {
      await goalsRepo.set(uid, plannedGoalToGoal(item, new Date().toISOString()));
      await plannedGoalsRepo.remove(uid, item.id);
      toast.success(`Now tracking ${item.name}`);
    } catch {
      toast.error("Could not start the goal");
    }
  }

  async function startAll() {
    const ok = await confirm({
      title: `Start tracking all ${drafts.length} goals?`,
      message: "They become regular goals and show up on your other pages from today.",
      confirmLabel: "Start all",
    });
    if (!ok) return;
    try {
      const now = new Date().toISOString();
      await goalsRepo.setMany(uid, drafts.map((d) => plannedGoalToGoal(d, now)));
      await Promise.all(drafts.map((d) => plannedGoalsRepo.remove(uid, d.id)));
      toast.success(`Now tracking ${drafts.length} new goals`);
    } catch {
      toast.error("Could not start the goals");
    }
  }

  async function remove(item: PlannedGoal) {
    const ok = await confirm({ message: `Remove "${item.name}" from your ${year} plan?`, confirmLabel: "Remove", danger: true });
    if (!ok) return;
    plannedGoalsRepo.remove(uid, item.id).catch(() => toast.error("Could not remove the goal"));
  }

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <CardTitle className="mb-1">New goals for {year}</CardTitle>
          <p className="text-sm text-muted">Drafts stay here until you start tracking them.</p>
        </div>
        <div className="flex shrink-0 gap-2">
          {drafts.length > 1 && year <= new Date().getFullYear() ? <Button size="sm" onClick={startAll}>Start all</Button> : null}
          {open !== "new" ? <Button size="sm" onClick={() => setOpen("new")}>Add goal</Button> : null}
        </div>
      </div>

      {open === "new" ? (
        <PlannedGoalForm
          onCancel={() => setOpen(null)}
          onSubmit={(fields) => save({ ...fields, id: createId(), year, createdAt: new Date().toISOString() })}
        />
      ) : null}

      {error ? (
        <p className="text-sm text-danger">Could not load your drafted goals.</p>
      ) : drafts.length === 0 ? (
        open === "new" || loading ? null : <p className="text-sm text-muted">No new goals drafted yet.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {drafts.map((item) => (
            <li key={item.id} className="py-3 first:pt-0 last:pb-0">
              {open === item.id ? (
                <PlannedGoalForm initial={item} onCancel={() => setOpen(null)} onSubmit={(fields) => save({ ...item, ...fields })} />
              ) : (
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="break-words">{item.name}</h3>
                    <p className="text-sm text-muted">{describeTargets(item)}</p>
                    {item.notes ? <p className="whitespace-pre-wrap break-words text-sm">{item.notes}</p> : null}
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <Button size="sm" onClick={() => start(item)} aria-label={`Start tracking ${item.name}`}>Start tracking</Button>
                    <Button size="sm" variant="ghost" onClick={() => setOpen(item.id)} aria-label={`Edit ${item.name}`}>Edit</Button>
                    <Button size="sm" variant="ghost" onClick={() => remove(item)} aria-label={`Remove ${item.name}`}>Remove</Button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function describeTargets(item: PlannedGoal): string {
  const parts = [
    [item.yearlyGoal, "a year"],
    [item.monthlyGoal, "a month"],
    [item.weeklyGoal, "a week"],
  ] as const;
  const set = parts.filter(([target]) => target > 0).map(([target, per]) => `${formatAmount(target)} ${per}`);
  if (set.length === 0) return "No target yet";
  return `${item.unit ? `${item.unit}: ` : ""}${set.join(", ")}`;
}

function PlannedGoalForm({
  initial,
  onSubmit,
  onCancel,
}: {
  initial?: PlannedGoal;
  onSubmit: (fields: Fields) => void;
  onCancel: () => void;
}) {
  const asText = (n: number | undefined) => (n === undefined ? "" : String(n));
  const [name, setName] = useState(initial?.name ?? "");
  const [unit, setUnit] = useState(initial?.unit ?? "");
  const [yearly, setYearly] = useState(initial?.yearlyGoal ? String(initial.yearlyGoal) : "");
  const [monthly, setMonthly] = useState(asText(initial?.monthlyGoal));
  const [weekly, setWeekly] = useState(asText(initial?.weeklyGoal));
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const yearlyGoal = normalizeGoalTargetInt(yearly);
  const suggested = suggestedTargets(yearlyGoal);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) {
      toast.error("Name the goal first");
      return;
    }
    onSubmit({
      name: name.trim(),
      unit: unit.trim(),
      yearlyGoal,
      monthlyGoal: monthly.trim() ? normalizeGoalTargetInt(monthly) : suggested.monthly,
      weeklyGoal: weekly.trim() ? normalizeGoalTargetInt(weekly) : suggested.weekly,
      notes: notes.trim(),
    });
  }

  const number = { type: "number", min: 0, step: 1, inputMode: "numeric" } as const;
  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-xl bg-bg-soft p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Goal"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Swim" autoFocus /></Field>
        <Field label="Unit"><Input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="laps" /></Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Yearly target"><Input {...number} value={yearly} onChange={(e) => setYearly(e.target.value)} /></Field>
        <Field label="Monthly target">
          <Input {...number} value={monthly} onChange={(e) => setMonthly(e.target.value)} placeholder={String(suggested.monthly)} />
        </Field>
        <Field label="Weekly target">
          <Input {...number} value={weekly} onChange={(e) => setWeekly(e.target.value)} placeholder={String(suggested.weekly)} />
        </Field>
      </div>
      <p className="text-xs text-muted">Leave monthly and weekly blank to split the yearly target evenly.</p>
      <Field label="Notes (optional)"><Textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Why it matters, or how you'll do it" /></Field>
      <div className="flex justify-end gap-2">
        <Button onClick={onCancel}>Cancel</Button>
        <Button type="submit" variant="primary">Save</Button>
      </div>
    </form>
  );
}
