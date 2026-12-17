// RAS Mains answer writing: ready-made feedback. Staff functions check the
// caller's aw_staff row on the server (team comments need a mentor); the
// admin ones check the admin role (with MFA) first and change team comments
// only.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { FeedbackList } from "@/lib/aw-feedback.server";
import { MAX_SNIPPET, type Snippet } from "@/lib/aw-feedback";

const server = () => import("@/lib/aw-feedback.server");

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

const snippet = z
  .object({
    id: z.string().uuid().optional(),
    body: z.string().trim().min(1, "Write the comment").max(MAX_SNIPPET),
    paper: z.string().trim().max(80).nullable(),
    subject: z.string().trim().max(120).nullable(),
    team: z.boolean(),
  })
  .refine((v) => !v.subject || v.paper, "Pick the paper for this subject");
const byId = z.object({ id: z.string().uuid() });

// ---------- Staff ----------

export const getFeedbackSnippets = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<FeedbackList> =>
    (await server()).staffFeedback(context.userId),
  );

export const saveFeedbackSnippet = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => snippet.parse(d))
  .handler(async ({ data, context }): Promise<Snippet> =>
    (await server()).saveSnippet({ userId: context.userId, admin: false }, data),
  );

export const deleteFeedbackSnippet = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => byId.parse(d))
  .handler(async ({ data, context }) => {
    await (await server()).deleteSnippet({ userId: context.userId, admin: false }, data.id);
    return { ok: true };
  });

// ---------- Admin ----------

export const adminGetFeedback = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<FeedbackList> => {
    await assertAdmin(context.userId);
    return (await server()).adminFeedback();
  });

export const adminSaveFeedback = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => snippet.parse(d))
  .handler(async ({ data, context }): Promise<Snippet> => {
    await assertAdmin(context.userId);
    return (await server()).saveSnippet({ userId: context.userId, admin: true }, data);
  });

export const adminDeleteFeedback = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => byId.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    await (await server()).deleteSnippet({ userId: context.userId, admin: true }, data.id);
    return { ok: true };
  });
