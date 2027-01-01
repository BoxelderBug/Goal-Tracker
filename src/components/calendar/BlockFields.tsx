"use client";

import type { BlockCategory } from "@/types/models";
import { useUserData } from "@/components/data/UserDataProvider";
import { updateSetting } from "@/lib/firebase/repos/userDoc";
import { BLOCK_CATEGORIES } from "@/lib/domain/idealWeek";
import { cn } from "@/lib/cn";
import { toast } from "@/components/ui/Toaster";

/** Pick any number of categories; the first one picked sets the block's tint. */
export function CategoryPicker({ value, onChange }: { value: BlockCategory[]; onChange: (next: BlockCategory[]) => void }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">Categories</legend>
      <div className="flex flex-wrap gap-1.5">
        {BLOCK_CATEGORIES.map((c) => {
          const on = value.includes(c.value);
          return (
            <button
              key={c.value}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? value.filter((v) => v !== c.value) : [...value, c.value])}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-sm transition",
                on ? "border-accent bg-accent-soft font-medium" : "border-border text-muted hover:bg-accent-soft",
              )}
            >
              <span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: c.color }} />
              {c.label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export function OptionalCheckbox({ checked, onChange }: { checked: boolean; onChange: (next: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm">
      <input type="checkbox" className="accent-[var(--accent)]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      Optional
    </label>
  );
}

/** Saved with the user's settings, so the Schedule and Ideal week agree on every device. */
export function HideSleepToggle() {
  const { uid, settings } = useUserData();
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm">
      <input
        type="checkbox"
        className="accent-[var(--accent)]"
        checked={settings.hideSleepHours}
        onChange={(e) =>
          updateSetting(uid, { hideSleepHours: e.target.checked }).catch(() => toast.error("Could not save that"))
        }
      />
      Hide sleeping hours
    </label>
  );
}
