// RAS Mains answer writing: students' purchases and invoices, and the admin's
// coupons, invoice details and invoice downloads.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Coupon } from "@/lib/aw-invoice";
import type { InvoiceSettings, Purchase } from "@/lib/aw-invoice.server";

const server = () => import("@/lib/aw-invoice.server");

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

export const getMyPurchases = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(
    async ({ context }): Promise<{ ready: boolean; invoices: boolean; purchases: Purchase[] }> =>
      (await server()).myPurchases(context.userId),
  );

const billingInput = z.object({
  id: z.string().uuid(),
  name: z.string().max(120),
  gstin: z.string().trim().max(15),
  state: z.string().max(60),
});

export const saveMyBilling = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => billingInput.parse(d))
  .handler(async ({ data, context }) => {
    const { id, ...billing } = data;
    await (await server()).saveBilling(context.userId, id, billing);
    return { ok: true };
  });

export const getMyInvoice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => (await server()).invoiceFile(context.userId, data.id));

// ---------- Admin ----------

export const adminGetInvoice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    return (await server()).invoiceFile(null, data.id);
  });

export const adminGetInvoiceSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<InvoiceSettings | null> => {
    await assertAdmin(context.userId);
    return (await server()).invoiceSettings();
  });

export const adminSaveInvoiceSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        legal_name: z.string().trim().max(160),
        gstin: z.string().trim().max(15),
        address: z.string().trim().max(500),
        state: z.string().max(60),
        email: z.string().trim().max(160),
        phone: z.string().trim().max(40),
        sac: z
          .string()
          .trim()
          .regex(/^\d{4,8}$/, "SAC is 4 to 8 digits"),
        gst_rate: z.number().min(0).max(28),
        prefix: z
          .string()
          .trim()
          .regex(/^[A-Za-z0-9-]{1,8}$/, "Use up to 8 letters, digits or -"),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<InvoiceSettings> => {
    await assertAdmin(context.userId);
    return (await server()).saveInvoiceSettings(data);
  });

export const adminGetCoupons = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ ready: boolean; coupons: Coupon[] }> => {
    await assertAdmin(context.userId);
    return (await server()).adminCoupons();
  });

export const adminSaveCoupon = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: z.string().uuid().optional(),
        code: z.string().trim().min(3).max(24),
        kind: z.enum(["percent", "flat"]),
        value: z.number().int().min(1).max(10_000_000),
        plan_ids: z.array(z.string().uuid()).max(200),
        max_uses: z.number().int().min(1).max(1_000_000).nullable(),
        once_per_student: z.boolean(),
        starts_at: z.string().datetime().nullable(),
        ends_at: z.string().datetime().nullable(),
        active: z.boolean(),
        note: z.string().max(500),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<Coupon> => {
    await assertAdmin(context.userId);
    return (await server()).saveCoupon(data);
  });

export const adminDeleteCoupon = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    return { result: await (await server()).deleteCoupon(data.id) };
  });
