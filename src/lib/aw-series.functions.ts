// RAS Mains test series: what's on sale, a student's series and results, and
// the admin's series and tests. Buying uses the plans' checkout
// (startPlanPurchase with the series' plan_id).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { AdminSeries, MySeries, SeriesOnSale, Test } from "@/lib/aw-series.server";

const server = () => import("@/lib/aw-series.server");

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

// ---------- Public ----------

export const getSeriesOnSale = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ ready: boolean; payments: boolean; series: SeriesOnSale[] }> =>
    (await server()).seriesOnSale(),
);

// ---------- Students ----------

export const getMySeries = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ ready: boolean; series: MySeries[] }> =>
    (await server()).mySeries(context.userId),
  );

// ---------- Admin ----------

const filePath = z
  .string()
  .regex(/^tests\/[0-9a-f-]{36}\.pdf$/)
  .nullable();
const iso = z.string().datetime({ offset: true });

export const adminGetSeries = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ ready: boolean; series: AdminSeries[] }> => {
    await assertAdmin(context.userId);
    return (await server()).adminSeries();
  });

export const adminSaveSeries = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: z.string().uuid().optional(),
        name: z.string().trim().min(2).max(80),
        description: z.string().max(2000),
        price_paise: z.number().int().min(100).max(10_000_000),
        validity_days: z.number().int().min(1).max(730),
        on_sale: z.boolean(),
        ai_precheck: z.boolean(),
        ai_audit: z.boolean(),
        position: z.number().int().min(0).max(1000),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    return (await server()).saveSeries(data);
  });

export const adminDeleteSeries = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    return { result: await (await server()).deleteSeries(data.id) };
  });

export const adminSaveTest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: z.string().uuid().optional(),
        series_id: z.string().uuid(),
        title: z.string().trim().min(2).max(160),
        instructions: z.string().max(3000),
        paper_path: filePath,
        model_answer_path: filePath,
        discussion_url: z.string().trim().max(500).nullable(),
        max_marks: z.number().int().min(1).max(1000),
        opens_at: iso,
        due_at: iso,
        position: z.number().int().min(0).max(1000),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<Test> => {
    await assertAdmin(context.userId);
    return (await server()).saveTest(data);
  });

export const adminDeleteTest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    await (await server()).deleteTest(data.id);
    return { ok: true };
  });

export const adminTestUploadUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    return (await server()).testUploadUrl();
  });
