"use client";

import { useMemo, useState, type FormEvent } from "react";
import { orderBy } from "firebase/firestore";
import type { BlockCategory, ScheduleBlock } from "@/types/models";
import { useUserData } from "@/components/data/UserDataProvider";
import { schedulesRepo } from "@/lib/firebase/repos";
import { addDays, getDateKey, normalizeDate, parseDateKey } from "@/lib/domain/dates";
import { googleCalendarUrl, scheduleToIcs } from "@/lib/domain/calendar";
import { DAY_MINUTES, blockCategories, isSleepBlock, minutesToTime, toMinutes } from "@/lib/domain/idealWeek";
import { getWeekRange } from "@/lib/domain/periods";
import { downloadFile } from "@/lib/download";
import { useCollection } from "@/hooks/useCollection";
import { createId } from "@/lib/id";
import { CategoryPicker, HideSleepToggle, OptionalCheckbox } from "@/components/calendar/BlockFields";
import { WeekGrid } from "@/components/calendar/WeekGrid";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardTitle } from "@/components/ui/Card";
import { Field } from "@/components/ui/Field";
import { Input, Select } from "@/components/ui/Input";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { Tabs } from "@/components/ui/Tabs";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { toast } from "@/components/ui/Toaster";

const VIEWS = [
  { value: "week", label: "Week" },
  { value: "list", label: "List" },
] as const;

/** The schedule has no "end of day", so a block running to midnight stops a minute short. */
const LAST_MINUTE = "23:59";

const todayKey = () => getDateKey(normalizeDate(new Date()));

interface EditorState {
  editing?: ScheduleBlock;
  date?: string;
  startTime?: string;
  endTime?: string;
}

export default function SchedulePage() {
  const { uid, goals, settings } = useUserData();
  const confirm = useConfirm();
  const { data: blocks, loading, error } = useCollection<ScheduleBlock>(
    () => schedulesRepo.query(uid, orderBy("date", "asc"), orderBy("startTime", "asc")),
    [uid],
  );
  const [view, setView] = useState<(typeof VIEWS)[number]["value"]>("week");
  const [anchor, setAnchor] = useState(() => normalizeDate(new Date()));
  const [moving, setMoving] = useState(false);
  const [editor, setEditor] = useState<EditorState | null>(null);

  const week = getWeekRange(anchor, settings.weekStart);
  const weekDates = Array.from({ length: 7 }, (_, i) => addDays(week.start, i));
  const weekKeys = weekDates.map(getDateKey);
  const nameOf = (id: string) => goals.find((g) => g.id === id)?.name ?? "General";

  // Upcoming blocks (today onward) by date.
  const upcoming = useMemo(() => {
    const today = todayKey();
    return blocks.filter((b) => b.date >= today);
  }, [blocks]);
  const grouped = useMemo(() => {
    const map = new Map<string, ScheduleBlock[]>();
    for (const b of upcoming) {
      if (settings.hideSleepHours && isSleepBlock(b)) continue;
      map.set(b.date, [...(map.get(b.date) ?? []), b]);
    }
    return Array.from(map.entries());
  }, [upcoming, settings.hideSleepHours]);

  async function remove(block: ScheduleBlock) {
    const ok = await confirm({ message: "Delete this time block?", confirmLabel: "Delete", danger: true });
    if (!ok) return;
    setEditor(null);
    schedulesRepo.remove(uid, block.id).catch(() => toast.error("Could not delete the block"));
  }

  function move(id: string, column: number, start: number, end: number) {
    schedulesRepo
      .merge(uid, {
        id,
        date: weekKeys[column],
        startTime: minutesToTime(start),
        endTime: end >= DAY_MINUTES ? LAST_MINUTE : minutesToTime(end),
      })
      .catch(() => toast.error("Could not move the block"));
  }

  function exportIcs() {
    if (upcoming.length === 0) {
      toast.info("No upcoming blocks to export");
      return;
    }
    downloadFile(`goal-tracker-schedule-${todayKey()}.ics`, scheduleToIcs(upcoming, nameOf), "text/calendar");
    toast.success(`Exported ${upcoming.length} blocks — import the file in Google Calendar`);
  }

  const short = (d: Date) => d.toLocaleDateString([], { month: "short", day: "numeric" });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl">Schedule</h1>
        <div className="flex flex-wrap gap-2">
          <Button onClick={exportIcs} title="Download an .ics you can import into Google Calendar">
            Export to calendar (.ics)
          </Button>
          <Button variant="primary" onClick={() => setEditor({})}>Add block</Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs aria-label="Schedule view" options={VIEWS} value={view} onChange={setView} />
        {view === "week" ? (
          <div className="flex items-center gap-1">
            <Button size="sm" variant="ghost" aria-label="Previous week" onClick={() => setAnchor(addDays(anchor, -7))}>←</Button>
            <Button size="sm" variant="ghost" aria-label="This week" onClick={() => setAnchor(normalizeDate(new Date()))}>•</Button>
            <Button size="sm" variant="ghost" aria-label="Next week" onClick={() => setAnchor(addDays(anchor, 7))}>→</Button>
            <span className="ml-1 text-sm font-medium" aria-live="polite">{short(week.start)} – {short(week.end)}</span>
          </div>
        ) : null}
        <div className="flex flex-wrap items-center gap-3">
          <HideSleepToggle />
          {view === "week" ? (
            <Button size="sm" aria-pressed={moving} onClick={() => setMoving(!moving)}>{moving ? "Done editing" : "Edit mode"}</Button>
          ) : null}
        </div>
      </div>

      {error ? (
        <EmptyState>Could not load your schedule. Check your connection and reload.</EmptyState>
      ) : loading ? (
        <EmptyState>Loading your schedule…</EmptyState>
      ) : view === "week" ? (
        <>
          {moving ? (
            <p className="text-sm text-muted">Drag a block to another time or day. With the keyboard, pick a block and use the arrow keys.</p>
          ) : null}
          <WeekGrid
            columns={weekDates.map((d, i) => ({
              key: weekKeys[i],
              name: d.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" }),
              header: (
                <span className={weekKeys[i] === todayKey() ? "text-accent-strong" : undefined}>
                  {d.toLocaleDateString([], { weekday: "short" })} {d.getDate()}
                </span>
              ),
            }))}
            blocks={blocks
              .filter((b) => b.startTime && weekKeys.includes(b.date))
              .map((b) => ({
                id: b.id,
                day: weekKeys.indexOf(b.date),
                startTime: b.startTime,
                // early blocks could be saved without an end
                endTime: b.endTime || minutesToTime(Math.min(toMinutes(b.startTime) + 60, DAY_MINUTES)),
                title: b.trackerId ? [nameOf(b.trackerId), b.notes].filter(Boolean).join(" · ") : b.notes || "General",
                categories: blockCategories(b),
                optional: b.optional ?? false,
              }))}
            hideSleep={settings.hideSleepHours}
            onPickTime={(column, startTime, endTime) =>
              setEditor({ date: weekKeys[column], startTime, endTime: endTime === "00:00" ? LAST_MINUTE : endTime })}
            onOpen={(id) => setEditor({ editing: blocks.find((b) => b.id === id) })}
            onMove={moving ? move : undefined}
          />
        </>
      ) : grouped.length === 0 ? (
        <EmptyState>No upcoming time blocks.</EmptyState>
      ) : (
        <div className="flex flex-col gap-3">
          {grouped.map(([day, dayBlocks]) => (
            <Card key={day} className="flex flex-col gap-2">
              <CardTitle>{parseDateKey(day).toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" })}</CardTitle>
              <ul className="flex flex-col divide-y divide-border">
                {dayBlocks.map((b) => (
                  <li key={b.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span className="min-w-0 break-words">
                      <span className="font-medium">{b.startTime}–{b.endTime}</span>{" "}
                      <span className="text-muted">{nameOf(b.trackerId)}{b.notes ? ` · ${b.notes}` : ""}</span>{" "}
                      {b.optional ? <Badge>Optional</Badge> : null}
                    </span>
                    <span className="flex shrink-0 items-center gap-1">
                      <a
                        href={googleCalendarUrl(b, nameOf(b.trackerId))}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Add to Google Calendar"
                        className="rounded-lg px-2 py-1 text-xs font-medium text-accent-strong transition hover:bg-accent-soft"
                      >
                        GCal
                      </a>
                      <Button size="sm" variant="ghost" onClick={() => setEditor({ editing: b })}>Edit</Button>
                      <Button size="sm" variant="ghost" onClick={() => remove(b)}>Delete</Button>
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      )}

      <Modal open={editor !== null} onClose={() => setEditor(null)} title={editor?.editing ? "Edit block" : "Add block"}>
        {editor ? <BlockForm state={editor} onDone={() => setEditor(null)} onDelete={remove} /> : null}
      </Modal>
    </div>
  );
}

function BlockForm({
  state,
  onDone,
  onDelete,
}: {
  state: EditorState;
  onDone: () => void;
  onDelete: (block: ScheduleBlock) => void;
}) {
  const { uid, goals } = useUserData();
  const { editing } = state;
  const [trackerId, setTrackerId] = useState(editing?.trackerId ?? "");
  const [date, setDate] = useState(editing?.date ?? state.date ?? todayKey());
  const [startTime, setStartTime] = useState(editing?.startTime ?? state.startTime ?? "09:00");
  const [endTime, setEndTime] = useState(editing?.endTime ?? state.endTime ?? "10:00");
  const [notes, setNotes] = useState(editing?.notes ?? "");
  const [categories, setCategories] = useState<BlockCategory[]>(editing ? blockCategories(editing) : []);
  const [optional, setOptional] = useState(editing?.optional ?? false);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!date || !startTime || startTime >= endTime) {
      toast.error("End time must be after start");
      return;
    }
    schedulesRepo
      .set(uid, {
        id: editing?.id ?? createId(),
        createdAt: editing?.createdAt ?? new Date().toISOString(),
        trackerId, date, startTime, endTime, notes: notes.trim(), categories, optional,
      })
      .catch(() => toast.error("Could not save the block"));
    onDone();
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 p-1">
      <Field label="What"><Input value={notes} onChange={(e) => setNotes(e.target.value)} autoFocus /></Field>
      <CategoryPicker value={categories} onChange={setCategories} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Goal">
          <Select value={trackerId} onChange={(e) => setTrackerId(e.target.value)}>
            <option value="">General</option>
            {goals
              .filter((g) => !g.archived || g.id === trackerId)
              .map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </Select>
        </Field>
        <Field label="Date"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Start"><Input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} /></Field>
        <Field label="End"><Input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} /></Field>
      </div>
      <OptionalCheckbox checked={optional} onChange={setOptional} />
      <div className="flex justify-end gap-2">
        {editing ? <Button variant="danger" className="mr-auto" onClick={() => onDelete(editing)}>Delete</Button> : null}
        <Button onClick={onDone}>Cancel</Button>
        <Button type="submit" variant="primary">Save</Button>
      </div>
    </form>
  );
}
