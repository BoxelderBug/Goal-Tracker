"use client";

import { useMemo, useState } from "react";
import type { KeyedValueMapDoc } from "@/types/models";
import { useUserData } from "@/components/data/UserDataProvider";
import { PERIOD_GOAL_OVERRIDES, deleteMetaValue, metaRef, setMetaValue } from "@/lib/firebase/repos/meta";
import { formatAmount } from "@/lib/domain/format";
import { useDoc } from "@/hooks/useDoc";
import { Input } from "@/components/ui/Input";
import { toast } from "@/components/ui/Toaster";

/**
 * Per-period target overrides — the same ones the Month and Year views read,
 * so a target planned here is live as soon as that period starts.
 */
export function useTargetOverrides(): Record<string, number> {
  const { uid } = useUserData();
  const { data } = useDoc<KeyedValueMapDoc>(() => metaRef(uid, PERIOD_GOAL_OVERRIDES), [uid]);
  return useMemo(() => data?.values ?? {}, [data]);
}

/** Target for one goal in one period; blank falls back to the goal's default. */
export function TargetInput({
  storageKey,
  defaultTarget,
  current,
  label,
}: {
  storageKey: string;
  defaultTarget: number;
  current: number | undefined;
  label: string;
}) {
  const { uid } = useUserData();
  const [draft, setDraft] = useState<string | null>(null);
  const stored = current === undefined ? "" : String(current);

  function persist() {
    if (draft === null) return;
    const text = draft.trim();
    const value = Number(text);
    setDraft(null);
    if (text === stored) return;
    if (text !== "" && (!Number.isFinite(value) || value < 0)) {
      toast.error("Enter a valid target");
      return;
    }
    const write =
      text === ""
        ? deleteMetaValue(uid, PERIOD_GOAL_OVERRIDES, storageKey)
        : setMetaValue(uid, PERIOD_GOAL_OVERRIDES, storageKey, value);
    write.catch(() => toast.error("Could not save target"));
  }

  return (
    <Input
      type="number" min={0} step="any" inputMode="decimal"
      className="max-w-24 shrink-0 py-1"
      placeholder={formatAmount(defaultTarget)}
      value={draft ?? stored}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={persist}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      aria-label={label}
    />
  );
}
