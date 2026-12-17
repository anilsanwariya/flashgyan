// RAS Mains answer writing: late-copy alert settings. Admin only (admin role
// with MFA); the alerts themselves are sent by the background tick.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { LateAlertAdmin } from "@/lib/aw-late-alerts.server";
import { MAX_WARN_HOURS, MIN_WARN_HOURS, type LateSettings } from "@/lib/aw-late-alerts";

const server = () => import("@/lib/aw-late-alerts.server");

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

export const adminGetLateAlerts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<LateAlertAdmin> => {
    await assertAdmin(context.userId);
    return (await server()).lateAlertAdmin();
  });

export const adminSaveLateAlerts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        enabled: z.boolean(),
        warn_hours: z.number().int().min(MIN_WARN_HOURS).max(MAX_WARN_HOURS),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<LateSettings> => {
    await assertAdmin(context.userId);
    return (await server()).saveLateSettings(data);
  });
