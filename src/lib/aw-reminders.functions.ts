// RAS Mains answer writing: Telegram reminders. Students turn their own on or
// off; the admin (admin role with MFA) sets the times and can switch them off.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { MyReminders, ReminderAdmin } from "@/lib/aw-reminders.server";
import type { ReminderSettings } from "@/lib/aw-reminders";

const server = () => import("@/lib/aw-reminders.server");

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

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

export const getMyReminders = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<MyReminders> =>
    (await server()).myReminders(context.userId),
  );

export const setMyReminders = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ on: z.boolean() }).parse(d))
  .handler(async ({ data, context }): Promise<MyReminders> =>
    (await server()).setMyReminders(context.userId, data.on),
  );

export const adminGetReminders = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ReminderAdmin> => {
    await assertAdmin(context.userId);
    return (await server()).reminderAdmin();
  });

export const adminSaveReminders = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ enabled: z.boolean(), morning: time, evening: time }).parse(d),
  )
  .handler(async ({ data, context }): Promise<ReminderSettings> => {
    await assertAdmin(context.userId);
    return (await server()).saveReminderSettings(data);
  });
