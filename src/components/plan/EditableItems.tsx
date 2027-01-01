"use client";

import { useState, type FormEvent } from "react";
import { createId } from "@/lib/id";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

export interface EditableItem {
  id: string;
  text: string;
  minutes?: number;
}

/** An ordered list edited in place: each change saves when you leave the field. */
export function EditableItems<T extends EditableItem>({
  items,
  onChange,
  create,
  name,
  placeholder,
  withMinutes,
}: {
  items: T[];
  onChange: (next: T[]) => void;
  create: (id: string, text: string) => T;
  /** what the list belongs to, for screen readers */
  name: string;
  placeholder: string;
  withMinutes?: boolean;
}) {
  const [draft, setDraft] = useState("");

  function add(event: FormEvent) {
    event.preventDefault();
    if (!draft.trim()) return;
    onChange([...items, create(createId(), draft.trim())]);
    setDraft("");
  }

  function swap(a: number, b: number) {
    const next = [...items];
    [next[a], next[b]] = [next[b], next[a]];
    onChange(next);
  }

  const patch = (id: string, change: Partial<EditableItem>) =>
    onChange(items.map((i) => (i.id === id ? { ...i, ...change } : i)));

  return (
    <div className="flex flex-col gap-2">
      {items.length > 0 ? (
        <ul className="flex flex-col gap-1">
          {items.map((item, index) => (
            <li key={item.id} className="flex items-start gap-1">
              <span aria-hidden className="w-5 shrink-0 pt-1 text-center text-sm text-muted">{withMinutes ? index + 1 : "•"}</span>
              <textarea
                // remounts when the stored text changes elsewhere
                key={item.text}
                defaultValue={item.text}
                rows={1}
                aria-label={`${name}, item ${index + 1}`}
                className="min-w-0 flex-1 resize-none rounded-lg border border-transparent bg-transparent px-2 py-1 text-sm outline-none [field-sizing:content] hover:border-border focus:border-accent"
                onKeyDown={(e) => {
                  if (e.key !== "Enter") return;
                  e.preventDefault();
                  e.currentTarget.blur();
                }}
                onBlur={(e) => {
                  const text = e.target.value.trim();
                  if (!text) e.target.value = item.text;
                  else if (text !== item.text) patch(item.id, { text });
                }}
              />
              {withMinutes ? (
                <label className="flex shrink-0 items-center gap-1 text-xs text-muted">
                  <Input
                    key={item.minutes}
                    type="number" min={0} max={600} step={1} inputMode="numeric"
                    defaultValue={item.minutes || ""}
                    aria-label={`Minutes for ${item.text}`}
                    className="w-16 px-2 py-1 text-sm"
                    onBlur={(e) => {
                      const minutes = Math.min(Math.max(Math.round(Number(e.target.value) || 0), 0), 600);
                      if (minutes !== (item.minutes ?? 0)) patch(item.id, { minutes });
                    }}
                  />
                  min
                </label>
              ) : null}
              <Button size="sm" variant="ghost" className="px-1.5 text-muted" aria-label={`Move ${item.text} up`} disabled={index === 0} onClick={() => swap(index, index - 1)}>↑</Button>
              <Button size="sm" variant="ghost" className="px-1.5 text-muted" aria-label={`Move ${item.text} down`} disabled={index === items.length - 1} onClick={() => swap(index, index + 1)}>↓</Button>
              <Button size="sm" variant="ghost" className="px-1.5 text-muted" aria-label={`Remove ${item.text}`} onClick={() => onChange(items.filter((i) => i.id !== item.id))}>×</Button>
            </li>
          ))}
        </ul>
      ) : null}
      <form onSubmit={add} className="flex gap-2">
        <Input
          className="min-w-0 py-1 text-sm"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={placeholder}
          aria-label={`Add to ${name}`}
        />
        <Button type="submit" size="sm">Add</Button>
      </form>
    </div>
  );
}
