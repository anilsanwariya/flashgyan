// RAS Mains answer writing: mentorship calls. Student functions act on the
// caller's own calls; mentor functions check the caller's aw_staff row on the
// server; the admin one checks the admin role (with MFA) first.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Call, CallView, MentorCalls, StudentCalls } from "@/lib/aw-calls.server";

const server = () => import("@/lib/aw-calls.server");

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

const callId = z.object({ call_id: z.string().uuid() });

// ---------- Students ----------

export const getMyCalls = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<StudentCalls> =>
    (await server()).studentCalls(context.userId),
  );

export const requestCall = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        topic: z.string().trim().min(5).max(1000),
        preferred: z.string().trim().max(300),
        phone: z.string().trim().min(10).max(20),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<Call> =>
    (await server()).requestCall(context.userId, data),
  );

export const cancelMyCall = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => callId.parse(d))
  .handler(async ({ data, context }) => {
    await (await server()).cancelMyCall(context.userId, data.call_id);
    return { ok: true };
  });

// ---------- Mentors ----------

export const getMentorCalls = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<MentorCalls> =>
    (await server()).mentorCalls(context.userId),
  );

export const scheduleCall = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    callId
      .extend({
        scheduled_at: z.string().datetime({ offset: true }),
        mode: z.enum(["video", "phone"]),
        link: z.string().trim().max(500),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<Call> =>
    (await server()).scheduleCall(context.userId, data),
  );

export const finishCall = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    callId.extend({ outcome: z.enum(["done", "missed"]), notes: z.string().max(5000) }).parse(d),
  )
  .handler(async ({ data, context }): Promise<Call> =>
    (await server()).finishCall(context.userId, data),
  );

export const mentorCancelCall = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => callId.extend({ reason: z.string().max(500) }).parse(d))
  .handler(async ({ data, context }) => {
    await (await server()).mentorCancelCall(context.userId, data);
    return { ok: true };
  });

// ---------- Admin ----------

export const adminGetCalls = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({ status: z.enum(["requested", "scheduled", "done", "missed", "cancelled", "all"]) })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<{ ready: boolean; calls: CallView[] }> => {
    await assertAdmin(context.userId);
    return (await server()).adminCalls(data.status);
  });
