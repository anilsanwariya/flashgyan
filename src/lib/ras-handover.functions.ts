// TASK-025: the RAS Bandhu hand-over switch (rules in supabase/functions/_shared/ras-handover.ts).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  DEFAULT_HANDOVER,
  HANDOVER_KEY,
  parseHandover,
  validBot,
  validSite,
  type RasHandover,
} from "../../supabase/functions/_shared/ras-handover.ts";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

/** The switch, read on the server; anything that fails counts as off. */
export async function readHandover(): Promise<RasHandover> {
  try {
    const { data, error } = await (await admin())
      .from("bot_settings")
      .select("value")
      .eq("key", HANDOVER_KEY)
      .maybeSingle();
    if (error) return DEFAULT_HANDOVER;
    return parseHandover(data?.value);
  } catch {
    return DEFAULT_HANDOVER;
  }
}

/** Public: whether the moved pages should send visitors to RAS Bandhu. */
export const getRasHandover = createServerFn({ method: "GET" }).handler(
  async (): Promise<RasHandover> => readHandover(),
);

async function assertAdmin(userId: string) {
  const { requireAdminMfa } = await import("@/lib/admin-mfa.server");
  await requireAdminMfa(userId);
  const { data, error } = await (await admin())
    .from("user_roles")
    .select("user_id")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Forbidden: admin role required");
}

export const saveRasHandover = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        on: z.boolean(),
        site: z
          .string()
          .trim()
          .transform((s) => s.replace(/\/+$/, ""))
          .refine(validSite, "Enter the site address, like https://rasbandhu.com"),
        bot: z
          .string()
          .trim()
          .transform((s) => s.replace(/^@/, ""))
          .refine((s) => s === "" || validBot(s), "Enter the bot's username, like RasBandhuBot"),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<RasHandover> => {
    await assertAdmin(context.userId);
    const { error } = await (await admin())
      .from("bot_settings")
      .upsert(
        { key: HANDOVER_KEY, value: data, updated_at: new Date().toISOString() },
        { onConflict: "key" },
      );
    if (error) throw new Error(error.message);
    return parseHandover(data);
  });
