// RAS Mains answer writing: re-evaluation requests. Students ask for their own
// checked copies; mentors answer (checked against aw_staff on the server); the
// admin sees them all (admin role with MFA).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { ReevalView } from "@/lib/aw-reeval";
import type { AdminReeval, MyReevals, ReevalCard } from "@/lib/aw-reeval.server";
import { REEVAL_REASON_MAX } from "@/lib/aw-reeval";

const server = () => import("@/lib/aw-reeval.server");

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

// ---------- Students ----------

export const getMyReevals = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<MyReevals> => (await server()).myReevals(context.userId));

export const askReeval = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        copy_id: z.string().uuid(),
        reason: z.string().max(REEVAL_REASON_MAX + 50),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<ReevalView> =>
    (await server()).requestReeval(context.userId, data.copy_id, data.reason),
  );

// ---------- Mentors ----------

export const getOpenReevals = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ReevalCard[] | null> =>
    (await server()).openReevals(context.userId),
  );

export const reevalUploadUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ reeval_id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) =>
    (await server()).reevalUploadUrl(context.userId, data.reeval_id),
  );

export const decideReeval = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        reeval_id: z.string().uuid(),
        marks: z.number().min(0).max(1000),
        reply: z.string().max(3000),
        checked_path: z.string().max(200).nullable(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<ReevalView> =>
    (await server()).decideReeval(context.userId, data),
  );

// ---------- Admin ----------

export const adminGetReevals = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ status: z.enum(["all", "open", "done"]) }).parse(d))
  .handler(async ({ data, context }): Promise<{ ready: boolean; reevals: AdminReeval[] }> => {
    await assertAdmin(context.userId);
    return (await server()).adminReevals(data.status);
  });
