"use client";

import { useState, type FormEvent } from "react";
import { orderBy } from "firebase/firestore";
import type { IdentityItem } from "@/types/models";
import { useUserData } from "@/components/data/UserDataProvider";
import { identityRepo } from "@/lib/firebase/repos";
import { useCollection } from "@/hooks/useCollection";
import { createId } from "@/lib/id";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field } from "@/components/ui/Field";
import { Input, Textarea } from "@/components/ui/Input";
import { toast } from "@/components/ui/Toaster";

export function IdentityList() {
  const { uid } = useUserData();
  const confirm = useConfirm();
  const { data: items, loading, error } = useCollection<IdentityItem>(
    () => identityRepo.query(uid, orderBy("createdAt", "asc")),
    [uid],
  );
  const [editingId, setEditingId] = useState<string | null>(null);

  function save(item: IdentityItem) {
    identityRepo.set(uid, item).catch(() => toast.error("Could not save"));
  }

  async function remove(item: IdentityItem) {
    const ok = await confirm({ message: `Remove "${item.name}"?`, confirmLabel: "Remove", danger: true });
    if (!ok) return;
    identityRepo.remove(uid, item.id).catch(() => toast.error("Could not remove"));
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">The parts of who you are that you want to focus on. This list carries over from year to year.</p>

      <Card>
        <IdentityForm
          submitLabel="Add"
          onSubmit={(fields) => save({ id: createId(), createdAt: new Date().toISOString(), ...fields })}
        />
      </Card>

      {error ? (
        <EmptyState>Could not load your list. Check your connection and reload.</EmptyState>
      ) : loading ? (
        <EmptyState>Loading…</EmptyState>
      ) : items.length === 0 ? (
        <EmptyState>Nothing here yet. Add the first one above.</EmptyState>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((item) => (
            <li key={item.id}>
              <Card>
                {editingId === item.id ? (
                  <IdentityForm
                    initial={item}
                    submitLabel="Save"
                    onCancel={() => setEditingId(null)}
                    onSubmit={(fields) => {
                      save({ ...item, ...fields });
                      setEditingId(null);
                    }}
                  />
                ) : (
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="break-words text-lg">{item.name}</h2>
                      {item.description ? <p className="whitespace-pre-wrap break-words text-sm text-muted">{item.description}</p> : null}
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <Button size="sm" variant="ghost" aria-label={`Edit ${item.name}`} onClick={() => setEditingId(item.id)}>Edit</Button>
                      <Button size="sm" variant="ghost" aria-label={`Remove ${item.name}`} onClick={() => remove(item)}>Remove</Button>
                    </div>
                  </div>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function IdentityForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: IdentityItem;
  submitLabel: string;
  onSubmit: (fields: Pick<IdentityItem, "name" | "description">) => void;
  onCancel?: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) {
      toast.error("Give it a name first");
      return;
    }
    onSubmit({ name: name.trim(), description: description.trim() });
    if (!initial) {
      setName("");
      setDescription("");
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <Field label="I am…">
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="A runner, a present friend, a builder" />
      </Field>
      <Field label="Description">
        <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} placeholder="What that means to you and how it shows up" />
      </Field>
      <div className="flex justify-end gap-2">
        {onCancel ? <Button onClick={onCancel}>Cancel</Button> : null}
        <Button type="submit" variant="primary">{submitLabel}</Button>
      </div>
    </form>
  );
}
