"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { deleteField } from "firebase/firestore";
import type { PlanPeriodKey, StoredPeriodPlan, YearPlan } from "@/types/models";
import { useUserData } from "@/components/data/UserDataProvider";
import { yearPlansRepo } from "@/lib/firebase/repos";
import { readPeriodPlan } from "@/lib/domain/yearPlan";
import { cn } from "@/lib/cn";
import { createId } from "@/lib/id";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Input, Textarea } from "@/components/ui/Input";
import { toast } from "@/components/ui/Toaster";

const SAVE_DELAY_MS = 800;

/** Text that saves itself shortly after typing stops, and on blur. */
function AutosaveText({
  value,
  onSave,
  multiline,
  ...rest
}: {
  value: string;
  onSave: (next: string) => void;
  multiline?: boolean;
  placeholder?: string;
  "aria-label"?: string;
}) {
  // null = nothing unsaved, so the stored value (and other devices' edits) shows
  const [draft, setDraft] = useState<string | null>(null);
  const pending = useRef<{ timer: ReturnType<typeof setTimeout>; save: () => void } | null>(null);
  if (draft !== null && draft === value) setDraft(null);

  function flush() {
    if (!pending.current) return;
    clearTimeout(pending.current.timer);
    const { save } = pending.current;
    pending.current = null;
    save();
  }

  // leaving the tab mid-sentence still saves
  useEffect(() => () => flush(), []);

  function change(next: string) {
    setDraft(next);
    if (pending.current) clearTimeout(pending.current.timer);
    pending.current = { timer: setTimeout(flush, SAVE_DELAY_MS), save: () => onSave(next) };
  }

  const shown = draft ?? value;
  return multiline ? (
    <Textarea {...rest} rows={4} value={shown} onChange={(e) => change(e.target.value)} onBlur={flush} />
  ) : (
    <Input {...rest} value={shown} onChange={(e) => change(e.target.value)} onBlur={flush} />
  );
}

/** Focus, to-dos and (optionally) notes for one year, quarter or month. */
export function PeriodPlanEditor({
  year,
  plan,
  periodKey,
  name,
  focusPlaceholder,
  itemPlaceholder = "Add something to get done",
  withNotes,
}: {
  year: number;
  plan: YearPlan | undefined;
  periodKey: PlanPeriodKey;
  name: string;
  focusPlaceholder?: string;
  itemPlaceholder?: string;
  withNotes?: boolean;
}) {
  const { uid } = useUserData();
  const { focus, notes, items } = readPeriodPlan(plan, periodKey);
  const [newItem, setNewItem] = useState("");

  function save(patch: StoredPeriodPlan) {
    yearPlansRepo
      .merge(uid, { id: String(year), periods: { [periodKey]: patch } })
      .catch(() => toast.error("Could not save your plan"));
  }

  function removeItem(id: string) {
    // a delete marker, which the stored type doesn't describe
    save({ items: { [id]: deleteField() } } as unknown as StoredPeriodPlan);
  }

  function addItem(event: FormEvent) {
    event.preventDefault();
    const text = newItem.trim();
    if (!text) return;
    save({ items: { [createId()]: { text, done: false } } });
    setNewItem("");
  }

  return (
    <div className="flex flex-col gap-3">
      <Field label="Focus">
        <AutosaveText value={focus} onSave={(v) => save({ focus: v })} placeholder={focusPlaceholder} aria-label={`Focus for ${name}`} />
      </Field>

      <div className="flex flex-col gap-1.5">
        {items.length > 0 ? (
          <ul className="flex flex-col">
            {items.map((item) => (
              <li key={item.id} className="flex items-start gap-2 text-sm">
                <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2 py-1">
                  <input
                    type="checkbox"
                    className="mt-1 accent-[var(--accent)]"
                    checked={item.done}
                    onChange={() => save({ items: { [item.id]: { done: !item.done } } })}
                  />
                  <span className={cn("min-w-0 break-words", item.done && "text-muted line-through")}>{item.text}</span>
                </label>
                <Button
                  size="sm"
                  variant="ghost"
                  className="px-1.5 text-muted"
                  aria-label={`Remove ${item.text}`}
                  onClick={() => removeItem(item.id)}
                >
                  ×
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
        <form onSubmit={addItem} className="flex gap-2">
          <Input
            className="min-w-0 py-1 text-sm"
            value={newItem}
            onChange={(e) => setNewItem(e.target.value)}
            placeholder={itemPlaceholder}
            aria-label={`New item for ${name}`}
          />
          <Button type="submit" size="sm">Add</Button>
        </form>
      </div>

      {withNotes ? (
        <Field label="Notes">
          <AutosaveText multiline value={notes} onSave={(v) => save({ notes: v })} aria-label={`Notes for ${name}`} />
        </Field>
      ) : null}
    </div>
  );
}
