// A daily question's model answer, folded until opened: the typed answer and a
// link to the photo or PDF. Used on the student's desk and the checking page.
import { useState } from "react";
import { BookOpenCheck, ChevronDown, FileText } from "lucide-react";
import type { ModelView } from "@/lib/aw-model.server";

export function ModelAnswer({ m, label = "Model answer" }: { m: ModelView; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-2.5 text-sm dark:border-emerald-900 dark:bg-emerald-950/30">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 text-left font-semibold text-emerald-900 dark:text-emerald-200"
      >
        <BookOpenCheck className="h-4 w-4 shrink-0" aria-hidden />
        <span className="flex-1">{label}</span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden
        />
      </button>
      {open && (
        <div className="mt-2 space-y-2">
          {m.text.trim() && <p className="whitespace-pre-wrap">{m.text}</p>}
          {m.url && (
            <a
              href={m.url}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex items-center gap-1 font-semibold text-emerald-800 dark:text-emerald-300"
            >
              <FileText className="h-4 w-4" /> Open the model answer{" "}
              {m.type === "pdf" ? "PDF" : "photo"}
            </a>
          )}
        </div>
      )}
    </div>
  );
}
