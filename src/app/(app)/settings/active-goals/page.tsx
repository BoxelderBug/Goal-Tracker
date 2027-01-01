import { redirect } from "next/navigation";

/** Moved to Goal planning; kept so old links still land. */
export default function MovedPage() {
  redirect("/goal-planning?tab=quick-edit");
}
