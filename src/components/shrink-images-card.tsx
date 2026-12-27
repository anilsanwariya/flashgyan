// Admin → Home → "Shrink old images": makes images uploaded before uploads
// were shrunk smaller, so every student download costs less. Runs in this
// browser: reads each image, and uploads a smaller copy through the usual
// upload functions (which remove the old file) when it saves enough.
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { listStudyImages, type ImageKind } from "@/lib/image-shrink.functions";
import { uploadFlashcardImage } from "@/lib/flashcards.functions";
import { uploadMcqImage } from "@/lib/mcq.functions";
import { uploadMcqPracticeImage } from "@/lib/mcq-practice.functions";
import { KEEP_BYTES, shrinkImage } from "@/lib/study-image";
import { toBase64 } from "@/lib/ca-image-file";

const KINDS: { kind: ImageKind; label: string }[] = [
  { kind: "flashcard", label: "flashcards" },
  { kind: "mcq", label: "MCQ tests" },
  { kind: "practice", label: "MCQ practice" },
];

const upload = {
  flashcard: uploadFlashcardImage,
  mcq: uploadMcqImage,
  practice: uploadMcqPracticeImage,
};

// Replace only when the copy is at least this much smaller.
const WORTH = 0.7;

type Progress = { label: string; checked: number; shrunk: number; saved: number; failed: number };

const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1)} MB`;

export function ShrinkImagesCard() {
  const [running, setRunning] = useState(false);
  const [p, setP] = useState<Progress | null>(null);
  const stop = useRef(false);

  async function run() {
    setRunning(true);
    stop.current = false;
    const prog: Progress = { label: "", checked: 0, shrunk: 0, saved: 0, failed: 0 };
    try {
      for (const { kind, label } of KINDS) {
        prog.label = label;
        let after: string | null = null;
        do {
          const page: Awaited<ReturnType<typeof listStudyImages>> = await listStudyImages({
            data: { kind, after, limit: 50 },
          });
          for (const img of page.rows) {
            if (stop.current) break;
            prog.checked++;
            try {
              const res = await fetch(img.url);
              if (!res.ok) throw new Error(`HTTP ${res.status}`);
              const blob = await res.blob();
              if (blob.size > KEEP_BYTES && blob.type !== "image/gif") {
                const small = await shrinkImage(blob);
                if (small.size < blob.size * WORTH) {
                  await upload[kind]({
                    data: {
                      id: img.id,
                      filename: "image",
                      contentType: small.type,
                      dataBase64: await toBase64(small),
                    },
                  });
                  prog.shrunk++;
                  prog.saved += blob.size - small.size;
                }
              }
            } catch {
              prog.failed++;
            }
            setP({ ...prog });
          }
          after = page.next;
        } while (after && !stop.current);
        if (stop.current) break;
      }
      toast.success(
        `Checked ${prog.checked} images, made ${prog.shrunk} smaller (${mb(prog.saved)} less per full view)`,
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't finish");
    } finally {
      setP({ ...prog });
      setRunning(false);
    }
  }

  return (
    <section className="rounded-2xl border border-border bg-card p-4 space-y-3">
      <div>
        <h3 className="font-semibold">Shrink old images</h3>
        <p className="text-sm text-muted-foreground">
          New flashcard, MCQ and banner images are made smaller when uploaded. This makes images
          uploaded earlier smaller too (over 300 KB, scaled to 1600 px), so students download less.
          Keep this page open until it finishes.
        </p>
      </div>
      {p && (
        <p className="text-sm" aria-live="polite">
          {running ? `Checking ${p.label}… ` : ""}
          {p.checked} checked · {p.shrunk} made smaller · {mb(p.saved)} saved
          {p.failed ? ` · ${p.failed} skipped` : ""}
        </p>
      )}
      <div className="flex gap-2">
        <Button onClick={run} disabled={running}>
          {running && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {running ? "Shrinking…" : "Shrink old images"}
        </Button>
        {running && (
          <Button variant="outline" onClick={() => (stop.current = true)}>
            Stop
          </Button>
        )}
      </div>
    </section>
  );
}
