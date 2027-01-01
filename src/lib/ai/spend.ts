import "server-only";

/**
 * Monthly AI spending, kept in Firestore under the signed-in user and written
 * with that user's own token. The server has no admin credentials, so Firestore
 * is also what proves the token is real: a forged or expired one can't reserve,
 * and nothing is sent to Claude without a reservation.
 */

const PROJECT = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "goal-tracker-d0a58";
const HOST =
  process.env.NODE_ENV !== "production" && process.env.FIRESTORE_EMULATOR_HOST
    ? `http://${process.env.FIRESTORE_EMULATOR_HOST}`
    : "https://firestore.googleapis.com";
const DATABASE = `projects/${PROJECT}/databases/(default)/documents`;

export class SpendUnavailable extends Error {}

/** The cap in dollars; AI_MONTHLY_BUDGET_USD overrides the $5 default. */
export function monthlyBudget(env: string | undefined = process.env.AI_MONTHLY_BUDGET_USD): number {
  const n = Number(env);
  return env && Number.isFinite(n) && n >= 0 ? n : 5;
}

/** The uid a Firebase ID token claims. Not verified here; see above. */
export function claimedUid(idToken: string): string | null {
  try {
    const claims = JSON.parse(Buffer.from(idToken.split(".")[1], "base64url").toString("utf8"));
    return typeof claims.sub === "string" && /^[\w-]{1,128}$/.test(claims.sub) ? claims.sub : null;
  } catch {
    return null;
  }
}

/** Add to this month's total and return the new total. Atomic, so parallel requests can't slip past the cap. */
export async function addSpend(uid: string, idToken: string, usd: number, month: string): Promise<number> {
  const response = await fetch(`${HOST}/v1/${DATABASE}:commit`, {
    method: "POST",
    headers: { Authorization: `Bearer ${idToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      writes: [
        {
          transform: {
            document: `${DATABASE}/users/${uid}/aiUsage/${month}`,
            fieldTransforms: [{ fieldPath: "costUsd", increment: { doubleValue: usd } }],
          },
        },
      ],
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new SpendUnavailable(`Firestore answered ${response.status}`);
  const body = await response.json();
  const value = body.writeResults?.[0]?.transformResults?.[0];
  const total = Number(value?.doubleValue ?? value?.integerValue);
  if (!Number.isFinite(total)) throw new SpendUnavailable("No total came back");
  return total;
}
