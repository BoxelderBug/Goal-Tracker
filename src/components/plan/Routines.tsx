"use client";

import type { Routine, RoutineId, RoutineStep } from "@/types/models";
import { useUserData } from "@/components/data/UserDataProvider";
import { routinesRepo } from "@/lib/firebase/repos";
import { minutesToTime, toMinutes } from "@/lib/domain/idealWeek";
import { useCollection } from "@/hooks/useCollection";
import { timeLabel } from "@/components/calendar/WeekGrid";
import { Card, CardTitle } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { toast } from "@/components/ui/Toaster";
import { EditableItems } from "./EditableItems";

const ROUTINES: { id: RoutineId; label: string; startTime: string; placeholder: string }[] = [
  { id: "morning", label: "Morning routine", startTime: "06:30", placeholder: "Make the bed, stretch, read" },
  { id: "evening", label: "Evening routine", startTime: "21:00", placeholder: "Set out clothes, journal, lights out" },
];

export function Routines() {
  const { uid } = useUserData();
  const { data, loading, error } = useCollection<Routine>(() => routinesRepo.query(uid), [uid]);

  if (error) return <EmptyState>Could not load your routines. Check your connection and reload.</EmptyState>;
  if (loading) return <EmptyState>Loading your routines…</EmptyState>;

  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      {ROUTINES.map(({ id, label, startTime, placeholder }) => (
        <RoutineCard
          key={id}
          label={label}
          placeholder={placeholder}
          routine={data.find((r) => r.id === id) ?? { id, startTime, steps: [] }}
          onSave={(routine) => routinesRepo.set(uid, routine).catch(() => toast.error("Could not save your routine"))}
        />
      ))}
    </div>
  );
}

function RoutineCard({
  label,
  placeholder,
  routine,
  onSave,
}: {
  label: string;
  placeholder: string;
  routine: Routine;
  onSave: (routine: Routine) => void;
}) {
  const total = routine.steps.reduce((sum, s) => sum + s.minutes, 0);
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <CardTitle className="mb-1">{label}</CardTitle>
          <p className="text-sm text-muted">
            {total > 0
              ? `${total} min, done by ${timeLabel(minutesToTime(toMinutes(routine.startTime) + total))}`
              : "Add steps in the order you do them. Minutes are optional."}
          </p>
        </div>
        <Field label="Starts at">
          <Input
            type="time"
            className="py-1"
            value={routine.startTime}
            onChange={(e) => {
              if (e.target.value) onSave({ ...routine, startTime: e.target.value });
            }}
          />
        </Field>
      </div>
      <EditableItems<RoutineStep>
        items={routine.steps}
        onChange={(steps) => onSave({ ...routine, steps })}
        create={(id, text) => ({ id, text, minutes: 0 })}
        name={label}
        placeholder={placeholder}
        withMinutes
      />
    </Card>
  );
}
