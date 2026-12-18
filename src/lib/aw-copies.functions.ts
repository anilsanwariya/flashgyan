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
  StudentProgress,
} from "@/lib/aw-copies.server";
import type { Subject } from "@/lib/aw-copy-extras.server";
import { MAX_COPY_PAGES } from "@/lib/aw-copies";
import { MAX_QUESTIONS_PER_FILE } from "@/lib/aw-copy-rules";
import { BULK_MAX } from "@/lib/aw-calendar";

const server = () => import("@/lib/aw-copies.server");
const extras = () => import("@/lib/aw-copy-extras.server");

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
// The paper and subject a student picked for a copy.
const picked = {
  paper: z.string().trim().min(1).max(80).optional(),
  subject: z.string().trim().min(1).max(120).optional(),
};
const part = z.object({
  pages: z.number().int().min(1).max(MAX_COPY_PAGES),
  questions: z.number().int().min(0).max(MAX_QUESTIONS_PER_FILE),
});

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
        z.object({
          kind: z.literal("daily"),
          question_id: z.string().uuid().optional(),
          ...picked,
        }),
        z.object({
          kind: z.literal("paper"),
          title: z.string().trim().min(2).max(160),
          ...picked,
        }),
        z.object({ kind: z.literal("test"), test_id: z.string().uuid() }),
      ])
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<StartedCopy> =>
    (await server()).startCopy(context.userId, data),
  );

export const submitCopy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        copy_id: z.string().uuid(),
        parts: z.array(part).min(1).max(MAX_COPY_PAGES).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<Copy> =>
    (await server()).submitCopy(context.userId, data.copy_id, data.parts),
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

export const adminGetQuestionDays = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ from: day, to: day }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    return (await server()).adminQuestionDays(data.from, data.to);
  });

export const adminSaveQuestionsBulk = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        items: z
          .array(z.object({ day, body: z.string().trim().min(1).max(10_000) }))
          .min(1)
          .max(BULK_MAX),
        marks: z.number().int().min(1).max(250),
        word_limit: z.number().int().min(10).max(5000).nullable(),
        plan_ids: z.array(z.string().uuid()).max(50),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { items, ...common } = data;
    return (await server()).saveQuestionsBulk(items, common);
  });

export const adminCopyQuestion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ id: z.string().uuid(), days: z.array(day).min(1).max(31) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    return (await server()).copyQuestion(data.id, data.days);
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

// ---------- Papers and subjects (admin) ----------

export const adminGetSubjects = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ ready: boolean; subjects: Subject[] }> => {
    await assertAdmin(context.userId);
    return (await extras()).listSubjects(true);
  });

export const adminSaveSubject = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: z.string().uuid().optional(),
        paper: z.string().trim().min(1).max(80),
        subject: z.string().trim().min(1).max(120),
        position: z.number().int().min(0).max(9999),
        active: z.boolean(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<Subject> => {
    await assertAdmin(context.userId);
    return (await extras()).saveSubject(data);
  });

export const adminDeleteSubject = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    await (await extras()).deleteSubject(data.id);
    return { ok: true };
  });

export const adminGetStudentProgress = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ user_id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }): Promise<StudentProgress> => {
    await assertAdmin(context.userId);
    return (await server()).studentProgress(data.user_id);
  });
