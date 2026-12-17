// RAS Mains answer writing: model answers for daily questions.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { ModelAnswer } from "@/lib/aw-model";
import type { StudentModel } from "@/lib/aw-model.server";

const server = () => import("@/lib/aw-model.server");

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

export const getMyModelAnswers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ ready: boolean; models: StudentModel[] }> =>
    (await server()).studentModels(context.userId),
  );

export const adminGetModels = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ ids: z.array(z.string().uuid()).max(300) }).parse(d))
  .handler(
    async ({
      data,
      context,
    }): Promise<{
      ready: boolean;
      models: Record<string, ModelAnswer & { url: string | null }>;
    }> => {
      await assertAdmin(context.userId);
      return (await server()).adminModels(data.ids);
    },
  );

export const adminSaveModel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        question_id: z.string().uuid(),
        text: z.string().max(20_000),
        path: z
          .string()
          .regex(/^questions\/[0-9a-f-]{36}\.(pdf|jpg|png|webp)$/)
          .nullable(),
        type: z.enum(["pdf", "image"]).nullable(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    return (await server()).saveModel(data);
  });
