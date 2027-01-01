"use client";

import { useMemo, useState, type FormEvent } from "react";
import type { Goal, IdealDayNote, IdealWeekBlock } from "@/types/models";
import { useUserData } from "@/components/data/UserDataProvider";
import { idealDayNotesRepo, idealWeekRepo, schedulesRepo } from "@/lib/firebase/repos";
import { addDays, getDateKey, isDateKey, normalizeDate, parseDateKey } from "@/lib/domain/dates";
import { formatAmount } from "@/lib/domain/format";
import {
  BLOCK_CATEGORIES, DAY_NAMES, blockCategories, buildIdealBlocks, endMinutes, idealWeekToSchedule, minutesToTime,
  orderedDays, summarizeIdealWeek, toMinutes, type IdealBlockDraft,
} from "@/lib/domain/idealWeek";
import { getWeekRange } from "@/lib/domain/periods";
import { getDefaultTargetForPeriod } from "@/lib/domain/targets";
import { plannableGoals } from "@/lib/domain/yearPlan";
import { useCollection } from "@/hooks/useCollection";
import { cn } from "@/lib/cn";
import { createId } from "@/lib/id";
import { CategoryPicker, HideSleepToggle, OptionalCheckbox } from "@/components/calendar/BlockFields";
import { WeekGrid } from "@/components/calendar/WeekGrid";
import { Button } from "@/components/ui/Button";
import { Card, CardTitle } from "@/components/ui/Card";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field } from "@/components/ui/Field";
import { Input, Select, Textarea } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { toast } from "@/components/ui/Toaster";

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
  const { data: dayNotes } = useCollection<IdealDayNote>(() => idealDayNotesRepo.query(uid), [uid]);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [noteDay, setNoteDay] = useState<number | null>(null);
  const [moving, setMoving] = useState(false);
  const days = orderedDays(settings.weekStart);
  const noteFor = (day: number) => dayNotes.find((n) => n.id === String(day))?.text ?? "";

  const names = useMemo(() => new Map(goals.map((g) => [g.id, g.name])), [goals]);
  const titleOf = (b: IdealWeekBlock) => b.title || names.get(b.trackerId) ||
    blockCategories(b).map((c) => BLOCK_CATEGORIES.find((k) => k.value === c)?.label).join(" + ");

  function move(id: string, column: number, start: number, end: number) {
    idealWeekRepo
      .merge(uid, { id, day: days[column], startTime: minutesToTime(start), endTime: minutesToTime(end) })
      .catch(() => toast.error("Could not move the block"));
  }

  if (error) return <EmptyState>Could not load your ideal week. Check your connection and reload.</EmptyState>;
  if (loading) return <EmptyState>Loading your ideal week…</EmptyState>;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          {moving
            ? "Drag a block to another time or day. With the keyboard, pick a block and use the arrow keys."
            : "How a week looks when it goes right. Click an empty hour to add a block, or a block to change it."}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <HideSleepToggle />
          {blocks.length > 0 ? (
            <Button aria-pressed={moving} onClick={() => setMoving(!moving)}>{moving ? "Done editing" : "Edit mode"}</Button>
          ) : null}
          <Button variant="primary" onClick={() => setEditor({})}>Add block</Button>
        </div>
      </div>

      <WeekGrid
        columns={days.map((day) => ({
          key: String(day),
          name: DAY_NAMES[day],
          header: (
            <>
              {DAY_NAMES[day].slice(0, 3)}
              <button
                type="button"
                onClick={() => setNoteDay(day)}
                aria-label={`${noteFor(day) ? "Edit" : "Add"} note for ${DAY_NAMES[day]}`}
                title={noteFor(day) || undefined}
                className="mt-0.5 block w-full cursor-pointer rounded px-1 text-xs font-normal text-muted hover:bg-accent-soft hover:text-text"
              >
                <span className={cn("line-clamp-3 break-words", noteFor(day) && "whitespace-pre-wrap text-left text-text")}>
                  {noteFor(day) || "+ Note"}
                </span>
              </button>
            </>
          ),
        }))}
        blocks={blocks.map((b) => ({
          ...b, day: days.indexOf(b.day), title: titleOf(b), categories: blockCategories(b), optional: b.optional ?? false,
        }))}
        hideSleep={settings.hideSleepHours}
        onPickTime={(column, startTime, endTime) => setEditor({ day: days[column], startTime, endTime })}
        onOpen={(id) => setEditor({ editing: blocks.find((b) => b.id === id) })}
        onMove={moving ? move : undefined}
      />
      <Summary blocks={blocks} goals={goals} />
      {blocks.length > 0 ? <AddToSchedule blocks={blocks} /> : null}

      <Modal open={editor !== null} onClose={() => setEditor(null)} title={editor?.editing ? "Edit block" : "Add block"}>
        {editor ? <BlockForm state={editor} onDone={() => setEditor(null)} /> : null}
      </Modal>
      <Modal open={noteDay !== null} onClose={() => setNoteDay(null)} title={noteDay === null ? "" : `${DAY_NAMES[noteDay]} note`}>
        {noteDay !== null ? <DayNoteForm day={noteDay} initial={noteFor(noteDay)} onDone={() => setNoteDay(null)} /> : null}
      </Modal>
    </div>
  );
}

function DayNoteForm({ day, initial, onDone }: { day: number; initial: string; onDone: () => void }) {
  const { uid } = useUserData();
  const [text, setText] = useState(initial);

  function submit(event: FormEvent) {
    event.preventDefault();
    const id = String(day);
    const write = text.trim() ? idealDayNotesRepo.set(uid, { id, text: text.trim() }) : idealDayNotesRepo.remove(uid, id);
    write.catch(() => toast.error("Could not save the note"));
    onDone();
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 p-1">
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={5}
        aria-label={`Note for ${DAY_NAMES[day]}`}
        placeholder="Anything that isn't a block: meal plan, reminders, who has the car"
        autoFocus
      />
      <div className="flex justify-end gap-2">
        <Button onClick={onDone}>Cancel</Button>
        <Button type="submit" variant="primary">Save</Button>
      </div>
    </form>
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
        <p className="mb-3 text-sm text-muted">
          {hoursLabel(summary.plannedHours)} planned
          {summary.optionalHours > 0 ? ` (${hoursLabel(summary.optionalHours)} optional)` : ""}, {hoursLabel(summary.freeHours)} open
          {blocks.some((b) => blockCategories(b).length > 1) ? ". A block in more than one category counts in each." : ""}
        </p>
        <ul className="flex flex-col gap-1.5 text-sm">
          {BLOCK_CATEGORIES.filter((c) => summary.byCategory.has(c.value)).map((c) => (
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
    categories: editing ? blockCategories(editing) : ["work"],
    optional: editing?.optional ?? false,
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
    const categories = draft.categories ?? [];
    if (categories.length === 0) {
      toast.error("Pick at least one category");
      return;
    }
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
          { ...draft, title: draft.title.trim(), category: categories[0], categories },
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
      <CategoryPicker value={draft.categories ?? []} onChange={(categories) => set({ categories })} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Goal, if it counts toward one" className="sm:col-span-2">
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
      <OptionalCheckbox checked={draft.optional ?? false} onChange={(optional) => set({ optional })} />
      <div className="flex justify-end gap-2">
        {editing ? <Button variant="danger" className="mr-auto" onClick={remove}>Delete</Button> : null}
        <Button onClick={onDone}>Cancel</Button>
        <Button type="submit" variant="primary">Save</Button>
      </div>
    </form>
  );
}
