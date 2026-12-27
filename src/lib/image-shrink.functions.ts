// "Shrink old images" (Admin → Home): lists study images a page at a time so
// the admin's browser can make the large ones smaller and upload them again
// through the usual image upload functions (which remove the old file).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function assertAdmin(userId: string) {
  const { requireAdminMfa } = await import("@/lib/admin-mfa.server");
  await requireAdminMfa(userId);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("user_roles")
    .select("user_id")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Forbidden: admin role required");
  return supabaseAdmin;
}

export const IMAGE_KINDS = {
  flashcard: { table: "flashcards", bucket: "flashcard-images" },
  mcq: { table: "mcq_questions", bucket: "mcq-images" },
  practice: { table: "mcq_practice_questions", bucket: "mcq-images" },
} as const;
export type ImageKind = keyof typeof IMAGE_KINDS;

export type StudyImage = { id: string; url: string };

export const listStudyImages = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        kind: z.enum(["flashcard", "mcq", "practice"]),
        after: z.string().uuid().nullable().default(null),
        limit: z.number().int().min(1).max(100).default(50),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<{ rows: StudyImage[]; next: string | null }> => {
    const admin = await assertAdmin(context.userId);
    const { table, bucket } = IMAGE_KINDS[data.kind];
    let q = admin
      .from(table as "flashcards")
      .select("id, image_url")
      .not("image_url", "is", null)
      .order("id", { ascending: true })
      .limit(data.limit);
    if (data.after) q = q.gt("id", data.after);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    const list = (rows ?? []) as { id: string; image_url: string }[];
    // Stored paths get a short link for the admin's browser to read the file.
    const { objectPath } = await import("@/lib/storage-images.server");
    const paths = list.map((r) => objectPath(bucket, r.image_url)).filter((p): p is string => !!p);
    const links = new Map<string, string>();
    if (paths.length) {
      const { data: signed } = await admin.storage.from(bucket).createSignedUrls(paths, 3600);
      for (const s of signed ?? []) if (s.path && s.signedUrl) links.set(s.path, s.signedUrl);
    }
    const out: StudyImage[] = [];
    for (const r of list) {
      const p = objectPath(bucket, r.image_url);
      const url = p ? links.get(p) : r.image_url.startsWith("https://") ? r.image_url : undefined;
      if (url) out.push({ id: r.id, url });
    }
    return { rows: out, next: list.length === data.limit ? list[list.length - 1].id : null };
  });
