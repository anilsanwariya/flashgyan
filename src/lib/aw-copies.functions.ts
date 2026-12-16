// RAS Mains answer writing: daily questions and answer copies.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type {
  AdminCopy,
  Copy,
  Question,
  QuestionView,
  StartedCopy,
  StudentDesk,
} from "@/lib/aw-copies.server";

const server = () => import("@/lib/aw-copies.server");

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
  if (!data) throw new Error("Admin access required");
}

const STATUSES = ["draft", "submitted", "checking", "review", "checked", "rejected"] as const;
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

// ---------- Students ----------

export const getStudentDesk = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<StudentDesk> =>
    (await server()).studentDesk(context.userId),
  );

export const startCopy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .discriminatedUnion("kind", [
        z.object({ kind: z.literal("daily"), question_id: z.string().uuid() }),
        z.object({ kind: z.literal("paper"), title: z.string().trim().min(2).max(160) }),
        z.object({ kind: z.literal("test"), test_id: z.string().uuid() }),
      ])
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<StartedCopy> =>
    (await server()).startCopy(context.userId, data),
  );

export const submitCopy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ copy_id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }): Promise<Copy> =>
    (await server()).submitCopy(context.userId, data.copy_id),
  );

export const getMyCopyUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ copy_id: z.string().uuid(), which: z.enum(["answer", "checked"]) }).parse(d),
  )
  .handler(async ({ data, context }) =>
    (await server()).myCopyUrl(context.userId, data.copy_id, data.which),
  );

// ---------- Admin ----------

export const adminGetQuestions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ from: day, to: day }).parse(d))
  .handler(async ({ data, context }): Promise<{ ready: boolean; questions: QuestionView[] }> => {
    await assertAdmin(context.userId);
    return (await server()).adminQuestions(data.from, data.to);
  });

export const adminSaveQuestion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: z.string().uuid().optional(),
        day,
        title: z.string().max(300),
        body: z.string().max(10_000),
        file_path: z
          .string()
          .regex(/^questions\/[0-9a-f-]{36}\.(pdf|jpg|png|webp)$/)
          .nullable(),
        file_type: z.enum(["pdf", "image"]).nullable(),
        marks: z.number().int().min(1).max(250),
        word_limit: z.number().int().min(10).max(5000).nullable(),
        plan_ids: z.array(z.string().uuid()).max(50),
        position: z.number().int().min(0).max(100),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<Question> => {
    await assertAdmin(context.userId);
    return (await server()).saveQuestion(data);
  });

export const adminDeleteQuestion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    await (await server()).deleteQuestion(data.id);
    return { ok: true };
  });

export const adminQuestionUploadUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ ext: z.enum(["pdf", "jpg", "png", "webp"]) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    return (await server()).questionUploadUrl(data.ext);
  });

export const adminGetCopies = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ status: z.enum([...STATUSES, "all"]) }).parse(d))
  .handler(async ({ data, context }): Promise<{ ready: boolean; copies: AdminCopy[] }> => {
    await assertAdmin(context.userId);
    return (await server()).adminCopies(data.status);
  });

export const adminGetCopyUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ copy_id: z.string().uuid(), which: z.enum(["answer", "checked"]) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    return (await server()).adminCopyUrl(data.copy_id, data.which);
  });
