// TASK-025: sends the moved pages to RAS Bandhu while the hand-over switch is on.
import { redirect } from "@tanstack/react-router";
import { getRasHandover } from "@/lib/ras-handover.functions";
import { movedUrl, type RasHandover } from "../../supabase/functions/_shared/ras-handover.ts";

// In the browser the switch is read once a minute, not on every navigation.
let cached: { at: number; value: Promise<RasHandover> } | null = null;

function handover(): Promise<RasHandover> {
  if (typeof window === "undefined") return getRasHandover();
  if (!cached || Date.now() - cached.at > 60_000) {
    const value = getRasHandover().catch(() => ({ on: false, site: "", bot: "" }));
    cached = { at: Date.now(), value };
  }
  return cached.value;
}

/** For a moved page's beforeLoad: redirects to the same page on RAS Bandhu when it's on. */
export async function redirectIfMoved(location: { pathname: string; searchStr: string }) {
  const h = await handover().catch(() => null);
  if (h?.on) throw redirect({ href: movedUrl(h, location.pathname, location.searchStr) });
}
