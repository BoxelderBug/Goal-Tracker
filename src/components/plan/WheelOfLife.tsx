"use client";

import { useState } from "react";
import { where } from "firebase/firestore";
import type { WheelItem } from "@/types/models";
import { useUserData } from "@/components/data/UserDataProvider";
import { wheelItemsRepo } from "@/lib/firebase/repos";
import { useCollection } from "@/hooks/useCollection";
import { createId } from "@/lib/id";
import { Button } from "@/components/ui/Button";
import { Card, CardTitle } from "@/components/ui/Card";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { toast } from "@/components/ui/Toaster";
import { TitleDescriptionForm } from "./TitleDescriptionForm";

/** ids are stored on the user's items: relabel freely, never re-id */
const WHEEL_CATEGORIES = [
  { id: "health", label: "Health", hint: "Body, sleep, food, mental health" },
  { id: "career", label: "Career", hint: "Work, direction, what you're building" },
  { id: "money", label: "Money", hint: "Saving, spending, debt, security" },
  { id: "family", label: "Family & friends", hint: "The people you want more time with" },
  { id: "love", label: "Love", hint: "Partner, dating, closeness" },
  { id: "growth", label: "Personal growth", hint: "Learning, habits, faith, purpose" },
  { id: "fun", label: "Fun & hobbies", hint: "Play, travel, rest, creativity" },
  { id: "home", label: "Home", hint: "Where you live and how it feels" },
];

export function WheelOfLife({ year }: { year: number }) {
  const { uid } = useUserData();
  const { data, loading, error } = useCollection<WheelItem>(
    () => wheelItemsRepo.query(uid, where("year", "==", year)),
    [uid, year],
  );

  if (error) return <EmptyState>Could not load your wheel of life. Check your connection and reload.</EmptyState>;
  if (loading) return <EmptyState>Loading your wheel of life…</EmptyState>;

  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      {WHEEL_CATEGORIES.map((category) => (
        <CategoryCard
          key={category.id}
          year={year}
          category={category}
          items={data
            .filter((i) => i.categoryId === category.id)
            .sort((a, b) => a.createdAt.localeCompare(b.createdAt))}
        />
      ))}
    </div>
  );
}

function CategoryCard({
  year,
  category,
  items,
}: {
  year: number;
  category: (typeof WHEEL_CATEGORIES)[number];
  items: WheelItem[];
}) {
  const { uid } = useUserData();
  const confirm = useConfirm();
  // "new" = the add form, otherwise the id of the item being edited
  const [open, setOpen] = useState<string | null>(null);

  function save(item: WheelItem) {
    wheelItemsRepo.set(uid, item).catch(() => toast.error("Could not save"));
    setOpen(null);
  }

  async function remove(item: WheelItem) {
    const ok = await confirm({ message: `Remove "${item.title}"?`, confirmLabel: "Remove", danger: true });
    if (!ok) return;
    wheelItemsRepo.remove(uid, item.id).catch(() => toast.error("Could not remove"));
  }

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <CardTitle className="mb-0">{category.label}</CardTitle>
          <p className="text-xs text-muted">{category.hint}</p>
        </div>
        {open !== "new" ? (
          <Button size="sm" className="shrink-0" aria-label={`Add to ${category.label}`} onClick={() => setOpen("new")}>Add</Button>
        ) : null}
      </div>

      {items.length > 0 ? (
        <ul className="flex flex-col divide-y divide-border">
          {items.map((item) => (
            <li key={item.id} className="py-3 first:pt-0 last:pb-0">
              {open === item.id ? (
                <TitleDescriptionForm
                  initialTitle={item.title}
                  initialDescription={item.description}
                  submitLabel="Save"
                  onCancel={() => setOpen(null)}
                  onSubmit={(title, description) => save({ ...item, title, description })}
                />
              ) : (
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="break-words">{item.title}</h3>
                    {item.description ? <p className="whitespace-pre-wrap break-words text-sm text-muted">{item.description}</p> : null}
                  </div>
                  <div className="flex shrink-0">
                    <Button size="sm" variant="ghost" aria-label={`Edit ${item.title}`} onClick={() => setOpen(item.id)}>Edit</Button>
                    <Button size="sm" variant="ghost" aria-label={`Remove ${item.title}`} onClick={() => remove(item)}>Remove</Button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : null}

      {open === "new" ? (
        <TitleDescriptionForm
          autoFocus
          submitLabel="Add"
          onCancel={() => setOpen(null)}
          onSubmit={(title, description) =>
            save({ id: createId(), year, categoryId: category.id, title, description, createdAt: new Date().toISOString() })
          }
        />
      ) : null}
    </Card>
  );
}
