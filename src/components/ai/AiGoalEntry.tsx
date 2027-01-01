"use client";

import { useState, type FormEvent } from "react";
import type { GoalEntryRequest, GoalEntryResult } from "@/lib/ai/goalEntrySchema";
import { useUserData } from "@/components/data/UserDataProvider";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { entriesRepo, goalsRepo, plannedGoalsRepo } from "@/lib/firebase/repos";
import { PERIOD_GOAL_OVERRIDES, setMetaValue } from "@/lib/firebase/repos/meta";
import { goalForAi, resolveProposals, type Proposal } from "@/lib/domain/aiGoalEntry";
import { getDateKey } from "@/lib/domain/dates";
import { getPeriodKey, getYearRange } from "@/lib/domain/periods";
import { overrideKey } from "@/lib/domain/targets";
import { Button } from "@/components/ui/Button";
import { Card, CardTitle } from "@/components/ui/Card";
import { Textarea } from "@/components/ui/Input";
import { toast } from "@/components/ui/Toaster";

/** Say it in your own words; Claude works out the entries and you confirm them. */
export function AiGoalEntry({ planYear }: { planYear: number }) {
  const { uid, goals, loading } = useUserData();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [found, setFound] = useState<{ proposals: Proposal[]; unclear: string[] } | null>(null);
  const [skipped, setSkipped] = useState<Set<string>>(new Set());

  async function read(event: FormEvent) {
    event.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    setError("");
    setFound(null);
    try {
      const now = new Date();
      const today = getDateKey(now);
      const token = await getFirebaseAuth().currentUser?.getIdToken();
      const body: GoalEntryRequest = { text, today, planYear, goals: goals.filter((g) => !g.archived).map(goalForAi) };
      const response = await fetch("/api/ai/goal-entry", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      });
      const reply: { result?: GoalEntryResult; error?: string } = await response.json().catch(() => ({}));
      if (!response.ok || !reply.result) {
        setError(reply.error ?? "AI entry didn't work that time. Try again.");
        return;
      }
      setSkipped(new Set());
      setFound(resolveProposals(reply.result, goals, today, now.toISOString()));
    } catch {
      setError("Couldn't reach AI entry. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  function write(p: Proposal): Promise<void> {
    if (p.kind === "entry") return entriesRepo.set(uid, p.entry);
    if (p.kind === "goal") return goalsRepo.set(uid, p.goal);
    if (p.kind === "planned") return plannedGoalsRepo.set(uid, p.planned);
    const period = getPeriodKey("year", getYearRange(new Date(p.year, 0, 1)));
    return setMetaValue(uid, PERIOD_GOAL_OVERRIDES, overrideKey(period, p.goalId), p.target);
  }

  const chosen = found?.proposals.filter((p) => !skipped.has(p.key)) ?? [];

  async function save() {
    setBusy(true);
    try {
      await Promise.all(chosen.map(write));
      toast.success(chosen.length === 1 ? "Saved" : `Saved ${chosen.length} items`);
      setFound(null);
      setText("");
    } catch {
      // writes use fixed ids, so saving again can't double anything up
      toast.error("Could not save everything. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="flex flex-col gap-3">
      <div>
        <CardTitle className="mb-1">Tell it in your own words</CardTitle>
        <p className="text-sm text-muted">Log progress, set a new goal or change a yearly target. You check it before anything is saved.</p>
      </div>
      <form onSubmit={read} className="flex flex-col gap-2">
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={2}
          maxLength={4000}
          className="min-h-16"
          aria-label="What to enter"
          placeholder="Ran 4 miles in 35 minutes yesterday. Next year I want to read 24 books."
        />
        <div className="flex justify-end">
          <Button type="submit" variant={found ? "default" : "primary"} disabled={busy || loading || !text.trim()}>
            {busy && !found ? "Reading…" : "Read it"}
          </Button>
        </div>
      </form>

      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}

      {found ? (
        <div className="flex flex-col gap-3 border-t border-border pt-3" aria-live="polite">
          {found.proposals.length > 0 ? (
            <ul className="flex flex-col gap-2">
              {found.proposals.map((p) => (
                <li key={p.key}>
                  <label className="flex cursor-pointer items-start gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="mt-1 accent-[var(--accent)]"
                      checked={!skipped.has(p.key)}
                      onChange={() => {
                        const next = new Set(skipped);
                        if (!next.delete(p.key)) next.add(p.key);
                        setSkipped(next);
                      }}
                    />
                    <span className="min-w-0 break-words">
                      <span className="font-medium">{p.title}</span>
                      <span className="block text-muted">{p.detail}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">Nothing to enter from that.</p>
          )}
          {found.unclear.length > 0 ? (
            <div className="text-sm">
              <p className="font-medium">Not entered</p>
              <ul className="list-disc pl-5 text-muted">{found.unclear.map((u) => <li key={u}>{u}</li>)}</ul>
            </div>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button onClick={() => setFound(null)} disabled={busy}>Cancel</Button>
            {found.proposals.length > 0 ? (
              <Button variant="primary" onClick={save} disabled={busy || chosen.length === 0}>
                {busy ? "Saving…" : `Save ${chosen.length}`}
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}
    </Card>
  );
}
