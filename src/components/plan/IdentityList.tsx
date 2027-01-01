"use client";

import { useState } from "react";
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
import { toast } from "@/components/ui/Toaster";
import { EditableItems } from "./EditableItems";
import { TitleDescriptionForm } from "./TitleDescriptionForm";

const FORM_TEXT = {
  titleLabel: "I am…",
  titlePlaceholder: "a runner, a present friend, a builder",
  descriptionPlaceholder: "What that means to you and how it shows up",
};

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
      <p className="text-sm text-muted">The parts of who you are that you want to focus on. Add one, then list the specifics underneath it. This carries over from year to year.</p>

      <Card>
        <TitleDescriptionForm
          {...FORM_TEXT}
          submitLabel="Add"
          onSubmit={(name, description) => save({ id: createId(), createdAt: new Date().toISOString(), name, description })}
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
                  <TitleDescriptionForm
                    {...FORM_TEXT}
                    initialTitle={item.name}
                    initialDescription={item.description}
                    submitLabel="Save"
                    onCancel={() => setEditingId(null)}
                    onSubmit={(name, description) => {
                      save({ ...item, name, description });
                      setEditingId(null);
                    }}
                  />
                ) : (
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="break-words text-lg">{/^i am\b/i.test(item.name) ? null : <span className="font-normal text-muted">I am </span>}{item.name}</h2>
                      {item.description ? <p className="whitespace-pre-wrap break-words text-sm text-muted">{item.description}</p> : null}
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <Button size="sm" variant="ghost" aria-label={`Edit ${item.name}`} onClick={() => setEditingId(item.id)}>Edit</Button>
                      <Button size="sm" variant="ghost" aria-label={`Remove ${item.name}`} onClick={() => remove(item)}>Remove</Button>
                    </div>
                  </div>
                )}
                <div className="mt-3">
                  <EditableItems
                    items={item.points ?? []}
                    onChange={(points) => save({ ...item, points })}
                    create={(id, text) => ({ id, text })}
                    name={`I am ${item.name}`}
                    placeholder="Add a point underneath"
                  />
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
