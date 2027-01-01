import * as z from "zod/v4";

const running = z.object({
  distanceMiles: z.number(),
  minutes: z.number(),
  workout: z
    .enum(["easy", "tempo", "long", "norwegian4x4", "intervals", "hill-repeats", "fartlek", "recovery", "progression", "threshold", "custom"])
    .nullable(),
});
const book = z.object({ title: z.string(), author: z.string().nullable(), pages: z.number().nullable(), rating: z.number().nullable() });

/** What Claude returns. Everything here is re-checked by resolveProposals before it's shown. */
export const GoalEntrySchema = z.object({
  entries: z
    .array(
      z.object({
        goalId: z.string().describe("id of one of the listed goals"),
        date: z.string().describe("YYYY-MM-DD"),
        amount: z.number().describe("in the goal's unit; 1 or 0 for yes/no goals; the score or weight for golf and weight goals"),
        notes: z.string().describe("extra detail the person mentioned, or empty"),
        running: running.nullable().describe("running goals only"),
        book: book.nullable().describe("reading goals only"),
      }),
    )
    .describe("progress to log on existing goals"),
  targets: z
    .array(z.object({ goalId: z.string(), year: z.number(), yearlyTarget: z.number() }))
    .describe("new yearly targets for existing goals"),
  newGoals: z
    .array(
      z.object({
        name: z.string(),
        unit: z.string().describe("what is counted, or empty"),
        year: z.number(),
        yearlyTarget: z.number().nullable(),
        monthlyTarget: z.number().nullable(),
        weeklyTarget: z.number().nullable(),
        notes: z.string().describe("why or how, if they said, or empty"),
      }),
    )
    .describe("goals the person wants to set that aren't in the list"),
  unclear: z.array(z.string()).describe("one short sentence for each thing that couldn't be entered, saying what's missing"),
});

export type GoalEntryResult = z.infer<typeof GoalEntrySchema>;

/** The goal facts Claude needs to match against. */
export const GoalEntryRequestSchema = z.object({
  text: z.string().trim().min(1).max(4000),
  today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  planYear: z.number().int().min(2000).max(2200),
  goals: z
    .array(z.object({ id: z.string().max(200), name: z.string().max(300), unit: z.string().max(100), kind: z.string().max(40) }))
    .max(300),
});

export type GoalEntryRequest = z.infer<typeof GoalEntryRequestSchema>;
