"use client";

import { useMemo, useState, type FormEvent } from "react";
import type { Goal, IdealWeekBlock, IdealWeekCategory } from "@/types/models";
import { useUserData } from "@/components/data/UserDataProvider";
import { idealWeekRepo, schedulesRepo } from "@/lib/firebase/repos";
import { addDays, getDateKey, isDateKey, normalizeDate, parseDateKey } from "@/lib/domain/dates";
import { formatAmount } from "@/lib/domain/format";
import {
  DAY_NAMES, IDEAL_WEEK_CATEGORIES, blockMinutes, buildIdealBlocks, endMinutes, idealWeekToSchedule,
  orderedDays, placeDayBlocks, summarizeIdealWeek, toMinutes, visibleHours, type IdealBlockDraft,
} from "@/lib/domain/idealWeek";
import { getWeekRange } from "@/lib/domain/periods";
import { getDefaultTargetForPeriod } from "@/lib/domain/targets";
import { plannableGoals } from "@/lib/domain/yearPlan";
import { useCollection } from "@/hooks/useCollection";
import { cn } from "@/lib/cn";
import { createId } from "@/lib/id";
import { Button } from "@/components/ui/Button";
import { Card, CardTitle } from "@/components/ui/Card";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field } from "@/components/ui/Field";
import { Input, Select } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { toast } from "@/components/ui/Toaster";

const HOUR_PX = 44;

const categoryOf = (value: IdealWeekCategory) =>
  IDEAL_WEEK_CATEGORIES.find((c) => c.value === value) ?? IDEAL_WEEK_CATEGORIES[IDEAL_WEEK_CATEGORIES.length - 1];

function hourLabel(hour: number): string {
  const h = hour % 24;
  return `${h % 12 || 12} ${h < 12 ? "am" : "pm"}`;
}

const timeLabel = (time: string) =>
  clockTime(time).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

function clockTime(time: string): Date {
  const minutes = toMinutes(time);
  return new Date(2000, 0, 1, Math.floor(minutes / 60), minutes % 60);
}

const hoursLabel = (hours: number) => `${formatAmount(Math.round(hours * 10) / 10)} h`;

interface EditorState {
  editing?: IdealWeekBlock;
  day?: number;
  startTime?: string;
  endTime?: string;
}

export function IdealWeek() {
  const { uid, goals, settings } = useUserData();
  const { data: blocks, loading, error } = useCollection<IdealWeekBlock>(() => idealWeekRepo.query(uid), [uid]);
  const [editor, setEditor] = useState<EditorState | null>(null);

  const names = useMemo(() => new Map(goals.map((g) => [g.id, g.name])), [goals]);
  const titleOf = (b: IdealWeekBlock) => b.title || names.get(b.trackerId) || categoryOf(b.category).label;

  if (error) return <EmptyState>Could not load your ideal week. Check your connection and reload.</EmptyState>;
  if (loading) return <EmptyState>Loading your ideal week…</EmptyState>;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          How a week looks when it goes right. Click an empty hour to add a block, or a block to change it.
        </p>
        <Button variant="primary" onClick={() => setEditor({})}>Add block</Button>
      </div>

      <WeekGrid blocks={blocks} days={orderedDays(settings.weekStart)} titleOf={titleOf} onEdit={setEditor} />
      <Summary blocks={blocks} goals={goals} />
      {blocks.length > 0 ? <AddToSchedule blocks={blocks} /> : null}

      <Modal open={editor !== null} onClose={() => setEditor(null)} title={editor?.editing ? "Edit block" : "Add block"}>
        {editor ? <BlockForm state={editor} onDone={() => setEditor(null)} /> : null}
      </Modal>
    </div>
  );
}

function WeekGrid({
  blocks,
  days,
  titleOf,
  onEdit,
}: {
  blocks: IdealWeekBlock[];
  days: number[];
  titleOf: (b: IdealWeekBlock) => string;
  onEdit: (state: EditorState) => void;
}) {
  const { from, to } = visibleHours(blocks);
  const hours = Array.from({ length: to - from }, (_, i) => from + i);
  const pad = (h: number) => `${String(h % 24).padStart(2, "0")}:00`;

  return (
    <Card className="overflow-x-auto p-0!">
      <div className="min-w-[46rem]">
        <div className="flex border-b border-border">
          <div className="sticky left-0 z-20 w-14 shrink-0 bg-surface" />
          {days.map((day) => (
            <div key={day} className="flex-1 border-l border-border py-2 text-center text-sm font-medium">
              {DAY_NAMES[day].slice(0, 3)}
            </div>
          ))}
        </div>
        <div className="flex">
          <div className="sticky left-0 z-20 w-14 shrink-0 bg-surface text-right text-xs text-muted">
            {hours.map((h) => (
              <div key={h} style={{ height: HOUR_PX }} className="pr-2 pt-0.5">{hourLabel(h)}</div>
            ))}
          </div>
          {days.map((day) => (
            <div key={day} className="relative min-w-0 flex-1 border-l border-border">
              {/* mouse shortcut only; keyboards use the Add block button */}
              {hours.map((h) => (
                <button
                  key={h}
                  type="button"
                  tabIndex={-1}
                  aria-hidden
                  style={{ height: HOUR_PX }}
                  className="block w-full cursor-pointer border-b border-border/50 hover:bg-accent-soft"
                  onClick={() => onEdit({ day, startTime: pad(h), endTime: pad(h + 1) })}
                />
              ))}
              {placeDayBlocks(blocks.filter((b) => b.day === day)).map(({ block, lane, lanes }) => {
                const height = Math.max((blockMinutes(block) / 60) * HOUR_PX - 2, 16);
                const { color, label } = categoryOf(block.category);
                const time = `${timeLabel(block.startTime)} – ${timeLabel(block.endTime)}`;
                return (
                  <button
                    key={block.id}
                    type="button"
                    title={`${titleOf(block)}, ${time} (${label})`}
                    aria-label={`Edit ${titleOf(block)}, ${DAY_NAMES[day]} ${time}, ${label}`}
                    onClick={() => onEdit({ editing: block })}
                    className="absolute z-10 flex cursor-pointer flex-col overflow-hidden rounded-md border-l-4 px-1 text-left text-xs leading-4 text-text hover:brightness-95"
                    style={{
                      top: ((toMinutes(block.startTime) - from * 60) / 60) * HOUR_PX + 1,
                      height,
                      left: `calc(${(lane / lanes) * 100}% + 1px)`,
                      width: `calc(${100 / lanes}% - 2px)`,
                      borderColor: color,
                      background: `color-mix(in oklab, ${color} 22%, var(--surface))`,
                    }}
                  >
                    <span className="w-full shrink-0 truncate font-medium">{titleOf(block)}</span>
                    {height >= 34 ? <span className="w-full shrink-0 truncate">{time}</span> : null}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}

function Summary({ blocks, goals }: { blocks: IdealWeekBlock[]; goals: Goal[] }) {
  const { settings } = useUserData();
  const summary = useMemo(() => summarizeIdealWeek(blocks), [blocks]);
  const goalRows = useMemo(() => {
    const range = getWeekRange(new Date(), settings.weekStart);
    return plannableGoals(goals)
      .map((goal) => ({
        goal,
        target: getDefaultTargetForPeriod(goal, "week", range, settings.weekStart),
        hours: summary.byGoal.get(goal.id) ?? 0,
      }))
      .filter((r) => r.hours > 0 || r.target > 0)
      .sort((a, b) => b.hours - a.hours);
  }, [goals, settings.weekStart, summary]);
  if (blocks.length === 0) return null;

  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Card>
        <CardTitle className="mb-1">Where the hours go</CardTitle>
        <p className="mb-3 text-sm text-muted">{hoursLabel(summary.plannedHours)} planned, {hoursLabel(summary.freeHours)} open</p>
        <ul className="flex flex-col gap-1.5 text-sm">
          {IDEAL_WEEK_CATEGORIES.filter((c) => summary.byCategory.has(c.value)).map((c) => (
            <li key={c.value} className="flex items-center gap-2">
              <span aria-hidden className="h-3 w-3 rounded-sm" style={{ background: c.color }} />
              <span className="flex-1">{c.label}</span>
              <span className="tabular-nums">{hoursLabel(summary.byCategory.get(c.value) ?? 0)}</span>
            </li>
          ))}
        </ul>
      </Card>
      {goalRows.length > 0 ? (
        <Card>
          <CardTitle className="mb-1">Time for your goals</CardTitle>
          <p className="mb-3 text-sm text-muted">Link a block to a goal to count its hours here.</p>
          <ul className="flex flex-col gap-1.5 text-sm">
            {goalRows.map(({ goal, target, hours }) => (
              <li key={goal.id} className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 break-words">
                  {goal.name}
                  {target > 0 ? <span className="text-xs text-muted"> {formatAmount(target)} {goal.unit} a week</span> : null}
                </span>
                <span className={cn("shrink-0 tabular-nums", hours === 0 && "text-warning")}>
                  {hours > 0 ? hoursLabel(hours) : "No time set"}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}

function AddToSchedule({ blocks }: { blocks: IdealWeekBlock[] }) {
  const { uid, settings } = useUserData();
  const [date, setDate] = useState(() => getDateKey(addDays(normalizeDate(new Date()), 7)));
  const [saving, setSaving] = useState(false);
  const range = isDateKey(date) ? getWeekRange(parseDateKey(date), settings.weekStart) : null;
  const short = (d: Date) => d.toLocaleDateString([], { month: "short", day: "numeric" });

  async function add() {
    if (!range) return;
    setSaving(true);
    try {
      await schedulesRepo.setMany(
        uid,
        idealWeekToSchedule(blocks, range.start, settings.weekStart, new Date().toISOString()),
      );
      toast.success(`Added to your schedule for ${short(range.start)} – ${short(range.end)}`);
    } catch {
      toast.error("Could not add to your schedule");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="flex flex-wrap items-end gap-3">
      <Field
        label="Use it for a real week"
        hint={range ? `${short(range.start)} – ${short(range.end)}. Adding the same week again updates it.` : "Pick any day in the week."}
      >
        <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      <Button onClick={add} disabled={saving || !range} className="sm:mb-5">{saving ? "Adding…" : "Add to Schedule"}</Button>
    </Card>
  );
}

function BlockForm({ state, onDone }: { state: EditorState; onDone: () => void }) {
  const { uid, goals, settings } = useUserData();
  const confirm = useConfirm();
  const { editing } = state;
  const [draft, setDraft] = useState<IdealBlockDraft>({
    title: editing?.title ?? "",
    category: editing?.category ?? "work",
    trackerId: editing?.trackerId ?? "",
    startTime: editing?.startTime ?? state.startTime ?? "09:00",
    endTime: editing?.endTime ?? state.endTime ?? "10:00",
  });
  const firstDay = editing?.day ?? state.day;
  const [days, setDays] = useState<number[]>(firstDay === undefined ? [] : [firstDay]);
  const set = (patch: Partial<IdealBlockDraft>) => setDraft((d) => ({ ...d, ...patch }));

  const order = orderedDays(settings.weekStart);
  const overnight =
    Boolean(draft.startTime && draft.endTime) &&
    draft.startTime !== draft.endTime &&
    endMinutes(draft.endTime) <= toMinutes(draft.startTime);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (days.length === 0) {
      toast.error("Pick at least one day");
      return;
    }
    if (!draft.startTime || !draft.endTime || draft.startTime === draft.endTime) {
      toast.error("Set a start and an end time");
      return;
    }
    idealWeekRepo
      .setMany(
        uid,
        buildIdealBlocks(
          { ...draft, title: draft.title.trim() },
          order.filter((d) => days.includes(d)),
          createId,
          new Date().toISOString(),
          editing,
        ),
      )
      .catch(() => toast.error("Could not save the block"));
    onDone();
  }

  async function remove() {
    if (!editing) return;
    const ok = await confirm({ message: `Delete this ${DAY_NAMES[editing.day]} block?`, confirmLabel: "Delete", danger: true });
    if (!ok) return;
    idealWeekRepo.remove(uid, editing.id).catch(() => toast.error("Could not delete the block"));
    onDone();
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 p-1">
      <Field label="What">
        <Input value={draft.title} onChange={(e) => set({ title: e.target.value })} placeholder="Deep work, gym, dinner together" autoFocus />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Type">
          <Select value={draft.category} onChange={(e) => set({ category: e.target.value as IdealWeekCategory })}>
            {IDEAL_WEEK_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </Select>
        </Field>
        <Field label="Goal (optional)">
          <Select value={draft.trackerId} onChange={(e) => set({ trackerId: e.target.value })}>
            <option value="">None</option>
            {goals
              .filter((g) => !g.archived || g.id === draft.trackerId)
              .map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </Select>
        </Field>
        <Field label="Start"><Input type="time" value={draft.startTime} onChange={(e) => set({ startTime: e.target.value })} /></Field>
        <Field label="End"><Input type="time" value={draft.endTime} onChange={(e) => set({ endTime: e.target.value })} /></Field>
      </div>
      {overnight ? <p className="text-xs text-muted">Runs past midnight, so it will show as two blocks.</p> : null}
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">{editing ? "Days (extra days get a copy)" : "Days"}</legend>
        <div className="flex flex-wrap gap-1.5">
          {order.map((day) => {
            const on = days.includes(day);
            return (
              <button
                key={day}
                type="button"
                aria-pressed={on}
                aria-label={DAY_NAMES[day]}
                onClick={() => setDays(on ? days.filter((d) => d !== day) : [...days, day])}
                className={cn(
                  "cursor-pointer rounded-lg border px-2.5 py-1 text-sm transition",
                  on ? "border-transparent bg-accent-strong text-on-accent" : "border-border hover:bg-accent-soft",
                )}
              >
                {DAY_NAMES[day].slice(0, 3)}
              </button>
            );
          })}
        </div>
      </fieldset>
      <div className="flex justify-end gap-2">
        {editing ? <Button variant="danger" className="mr-auto" onClick={remove}>Delete</Button> : null}
        <Button onClick={onDone}>Cancel</Button>
        <Button type="submit" variant="primary">Save</Button>
      </div>
    </form>
  );
}
