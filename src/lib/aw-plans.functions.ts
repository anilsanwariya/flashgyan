// RAS Mains answer writing: plans, purchases and the admin's plans and sales.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type {
  CheckoutOrder,
  FreeOrder,
  MyAnswerWriting,
  Plan,
  Sale,
  Subscription,
} from "@/lib/aw-plans.server";

import type { AwOverview } from "@/lib/aw-dashboard.server";
import type { RenewalAdmin } from "@/lib/aw-renewal.server";

const server = () => import("@/lib/aw-plans.server");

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

// ---------- Public and students ----------

export const getPlansOnSale = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ ready: boolean; plans: Plan[]; payments: boolean }> =>
    (await server()).plansOnSale(),
);

export const getMyAnswerWriting = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<MyAnswerWriting> =>
    (await server()).myAnswerWriting(context.userId),
  );

export const startPlanPurchase = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ plan_id: z.string().uuid(), coupon: z.string().trim().max(40).optional() }).parse(d),
  )
  .handler(async ({ data, context }): Promise<CheckoutOrder | FreeOrder> =>
    (await server()).createOrder(context.userId, data.plan_id, data.coupon),
  );

// The price after a coupon, before checkout. The order checks it again.
export const checkPlanCoupon = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ plan_id: z.string().uuid(), code: z.string().trim().min(1).max(40) }).parse(d),
  )
  .handler(async ({ data, context }) =>
    (await server()).couponForPlan(context.userId, data.plan_id, data.code),
  );

export const confirmPlanPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        order_id: z.string().min(1).max(64),
        payment_id: z.string().min(1).max(64),
        signature: z.string().min(1).max(256),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<Subscription> =>
    (await server()).confirmPayment(context.userId, data),
  );

// ---------- Admin ----------

const planInput = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(80),
  description: z.string().max(2000),
  price_paise: z.number().int().min(100).max(10_000_000),
  validity_days: z.number().int().min(1).max(730),
  daily_answers: z.number().int().min(0).max(20),
  paper_credits: z.number().int().min(0).max(500),
  call_credits: z.number().int().min(0).max(100),
  ai_precheck: z.boolean(),
  ai_audit: z.boolean(),
  on_sale: z.boolean(),
  position: z.number().int().min(0).max(1000),
});

export const adminGetPlans = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    return (await server()).adminPlans();
  });

export const adminSavePlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => planInput.parse(d))
  .handler(async ({ data, context }): Promise<Plan> => {
    await assertAdmin(context.userId);
    return (await server()).savePlan(data);
  });

export const adminDeletePlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    return { result: await (await server()).deletePlan(data.id) };
  });

export const adminGetSales = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        status: z.enum(["all", "active", "expired", "pending", "cancelled", "refunded"]),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<Sale[]> => {
    await assertAdmin(context.userId);
    return (await server()).sales(data.status);
  });

export const adminGrantPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        student: z.string().trim().min(2).max(200),
        plan_id: z.string().uuid(),
        note: z.string().max(500),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    return (await server()).grantPlan(data);
  });

export const adminSetSaleStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        status: z.enum(["refunded", "cancelled"]),
        note: z.string().max(500),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    await (await server()).setSaleStatus(data.id, data.status, data.note);
    return { ok: true };
  });

export const adminGetAwOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AwOverview> => {
    await assertAdmin(context.userId);
    return (await import("@/lib/aw-dashboard.server")).awOverview();
  });

export const adminGetRenewals = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<RenewalAdmin> => {
    await assertAdmin(context.userId);
    return (await import("@/lib/aw-renewal.server")).renewalAdmin();
  });
