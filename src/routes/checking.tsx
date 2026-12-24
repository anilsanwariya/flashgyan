import { createFileRoute, Link } from "@tanstack/react-router";
import { redirectIfMoved } from "@/lib/ras-handover";
import { ArrowLeft, ClipboardCheck, Loader2 } from "lucide-react";
import { CheckingDesk } from "@/components/aw-checking";
import { accountHref, useStudentUser } from "@/hooks/use-student";

// Evaluators and mentors check RAS Mains answer copies here.
export const Route = createFileRoute("/checking")({
  // TASK-025: moved to RAS Bandhu while the hand-over switch is on.
  beforeLoad: ({ location }) => redirectIfMoved(location),
  head: () => ({
    meta: [{ title: "Answer checking — FlashGyan" }, { name: "robots", content: "noindex" }],
  }),
  component: CheckingPage,
});

function CheckingPage() {
  const { loading, user } = useStudentUser();
  return (
    <div className="min-h-dvh bg-gradient-to-br from-teal-50 via-background to-emerald-50/40 dark:from-teal-950/30 dark:via-background dark:to-background">
      <header className="mx-auto max-w-5xl px-4 pt-5">
        <Link
          to="/answer-writing"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground/70 hover:text-foreground rounded-full h-10 px-4 bg-white/60 dark:bg-black/40 border border-border/40"
        >
          <ArrowLeft className="h-4 w-4" /> Answer writing
        </Link>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6 space-y-6">
        <h1 className="flex items-center gap-2 text-2xl font-extrabold tracking-tight">
          <ClipboardCheck className="h-6 w-6 text-teal-700" /> Answer checking
        </h1>
        {loading ? (
          <Loader2 className="h-6 w-6 animate-spin" />
        ) : user ? (
          <CheckingDesk />
        ) : (
          <p className="text-sm">
            <a href={accountHref("/checking")} className="font-semibold text-teal-700 underline">
              Sign in
            </a>{" "}
            with the account the admin added as checking staff.
          </p>
        )}
      </main>
    </div>
  );
}
