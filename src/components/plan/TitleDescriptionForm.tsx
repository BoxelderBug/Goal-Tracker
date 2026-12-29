"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Input, Textarea } from "@/components/ui/Input";
import { toast } from "@/components/ui/Toaster";

/** Add/edit form for a titled note. Clears after submit so several can be added in a row. */
export function TitleDescriptionForm({
  initialTitle = "",
  initialDescription = "",
  titleLabel = "Title",
  titlePlaceholder,
  descriptionPlaceholder,
  submitLabel,
  onSubmit,
  onCancel,
  autoFocus,
}: {
  initialTitle?: string;
  initialDescription?: string;
  titleLabel?: string;
  titlePlaceholder?: string;
  descriptionPlaceholder?: string;
  submitLabel: string;
  onSubmit: (title: string, description: string) => void;
  onCancel?: () => void;
  autoFocus?: boolean;
}) {
  const [title, setTitle] = useState(initialTitle);
  const [description, setDescription] = useState(initialDescription);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!title.trim()) {
      toast.error("Give it a title first");
      return;
    }
    onSubmit(title.trim(), description.trim());
    setTitle("");
    setDescription("");
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <Field label={titleLabel}>
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={titlePlaceholder} autoFocus={autoFocus} />
      </Field>
      <Field label="Description">
        <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} placeholder={descriptionPlaceholder} />
      </Field>
      <div className="flex justify-end gap-2">
        {onCancel ? <Button onClick={onCancel}>Cancel</Button> : null}
        <Button type="submit" variant="primary">{submitLabel}</Button>
      </div>
    </form>
  );
}
