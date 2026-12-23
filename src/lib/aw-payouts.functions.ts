// RAS Mains answer writing: paying evaluators and mentors for a period. All
// admin-only; each checks the admin role (with MFA) first.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { PaidOut, PayoutPreview, PayoutRecord } from "@/lib/aw-payouts.server";
import type { PayoutLine } from "@/lib/aw-payouts";

const server = () => import("@/lib/aw-payouts.server");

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

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const period = z.object({ from: day, to: day });

export const adminPayoutPreview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => period.parse(d))
  .handler(async ({ data, context }): Promise<PayoutPreview> => {
    await assertAdmin(context.userId);
    return (await server()).payoutPreview(data);
  });

export const adminPayOut = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    period
      .extend({
        staff_ids: z.array(z.string().uuid()).min(1).max(200),
        reference: z.string().trim().max(200),
        // When the preview was read; only earnings up to then are marked.
        as_of: z.string().datetime({ offset: true }).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<{ paid: PaidOut[]; total_paise: number }> => {
    await assertAdmin(context.userId);
    return (await server()).payOut(data, context.userId);
  });

export const adminPayoutHistory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ ready: boolean; payouts: PayoutRecord[] }> => {
    await assertAdmin(context.userId);
    return (await server()).payoutHistory();
  });

export const adminPayoutLines = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ payout_id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }): Promise<{ payout: PayoutRecord; lines: PayoutLine[] }> => {
    await assertAdmin(context.userId);
    return (await server()).payoutLines(data.payout_id);
  });
