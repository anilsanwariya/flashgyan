// RAS Mains answer writing: evaluators and mentors checking copies. Each
// staff function checks the caller's aw_staff row on the server; the admin
// ones check the admin role (with MFA) first.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Staff, StaffAdminRow, StaffCopy, StaffDesk } from "@/lib/aw-staff.server";
import type { StudentProgress } from "@/lib/aw-copies.server";

const server = () => import("@/lib/aw-staff.server");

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

const copyId = z.object({ copy_id: z.string().uuid() });

// ---------- Staff ----------

export const getStaffDesk = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<StaffDesk> => (await server()).staffDesk(context.userId));

export const takeCopy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => copyId.parse(d))
  .handler(async ({ data, context }): Promise<StaffCopy> =>
    (await server()).takeCopy(context.userId, data.copy_id),
  );

// The student's progress, from a copy the caller can see.
export const getStudentProgress = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => copyId.parse(d))
  .handler(async ({ data, context }): Promise<StudentProgress> =>
    (await server()).progressForCopy(context.userId, data.copy_id),
  );

export const releaseCopy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => copyId.parse(d))
  .handler(async ({ data, context }) => {
    await (await server()).releaseCopy(context.userId, data.copy_id);
    return { ok: true };
  });

export const getStaffCopyUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => copyId.extend({ which: z.enum(["answer", "checked"]) }).parse(d))
  .handler(async ({ data, context }) =>
    (await server()).staffCopyUrl(context.userId, data.copy_id, data.which),
  );

export const checkedUploadUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => copyId.parse(d))
  .handler(async ({ data, context }) =>
    (await server()).checkedUploadUrl(context.userId, data.copy_id),
  );

export const attachChecked = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    copyId.extend({ path: z.string().regex(/^checked\/AW-\d{6,}-\d{10,}\.pdf$/) }).parse(d),
  )
  .handler(async ({ data, context }) =>
    (await server()).attachChecked(context.userId, data.copy_id, data.path),
  );

export const submitCheck = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    copyId
      .extend({
        marks: z.number().min(0).max(1000),
        max_marks: z.number().int().min(1).max(1000).nullable(),
        feedback: z.string().max(5000),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<StaffCopy> =>
    (await server()).submitCheck(context.userId, data),
  );

export const reviewCopy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    copyId.extend({ approve: z.boolean(), note: z.string().max(2000) }).parse(d),
  )
  .handler(async ({ data, context }): Promise<StaffCopy> =>
    (await server()).reviewCopy(context.userId, data),
  );

// ---------- Admin ----------

export const adminGetStaff = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(
    async ({ context }): Promise<{ ready: boolean; staff: StaffAdminRow[]; as_of?: string }> => {
      await assertAdmin(context.userId);
      return (await server()).adminStaff();
    },
  );

const paise = z.number().int().min(0).max(10_000_00);

export const adminSaveStaff = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        user_id: z.string().uuid().optional(),
        account: z.string().trim().max(200).optional(),
        role: z.enum(["evaluator", "mentor"]),
        name: z.string().trim().min(1).max(100),
        phone: z.string().trim().max(30),
        rate_daily_paise: paise,
        rate_paper_paise: paise,
        rate_call_paise: paise.optional(),
        active: z.boolean(),
      })
      .refine((v) => v.user_id || v.account, "Enter their email or Telegram @username")
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<Staff> => {
    await assertAdmin(context.userId);
    return (await server()).saveStaff(data);
  });

export const adminMarkPaid = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        staff_id: z.string().uuid(),
        // When the staff list was read; only earnings up to then are marked.
        as_of: z.string().datetime({ offset: true }).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    return (await server()).markPaid(data.staff_id, context.userId, data.as_of);
  });
