import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
const imgs = () => import("@/lib/storage-images.server");

const BUCKET = "home-banners";

export type HomeBanner = {
  id: string;
  storage_path: string;
  order_index: number;
  url: string;
};

export type HomeSettings = {
  cta_label: string;
  cta_subtitle: string;
  cta_url: string;
  cta_caption: string;
  lock_flashcards: boolean;
  lock_mcq: boolean;
  lock_mcq_practice: boolean;
  lock_saathi: boolean;
  lock_cta: boolean;
  hide_app_store: boolean;
  hide_google_play: boolean;
  hide_flashcards: boolean;
  hide_mcq_practice: boolean;
  hide_mcq: boolean;
  hide_saathi: boolean;
  // The Rajasthan atlas card (false where the column isn't there yet).
  hide_atlas: boolean;
  // The current affairs reader's card (false where the column isn't there yet).
  hide_current_affairs: boolean;
  // RAS Mains answer writing's card. Hidden until its migration adds the column,
  // because the feature can't sell plans before that.
  hide_answer_writing: boolean;
};

// Columns added by later migrations, newest first. Reads and saves leave out any
// the database doesn't have yet, so the homepage works before each migration runs.
const OPTIONAL_COLUMNS = ["hide_answer_writing", "hide_current_affairs", "hide_atlas"] as const;
type OptionalColumn = (typeof OPTIONAL_COLUMNS)[number];

function missingColumn(message: string, among: readonly OptionalColumn[]) {
  return among.find((c) => message.includes(c));
}

export type HomeData = {
  banners: HomeBanner[];
  settings: HomeSettings;
  /**
   * TASK-025: answer writing and SAATHI have moved to RAS Bandhu, so their cards are hidden
   * whatever the visibility settings say (which are kept for turning the hand-over off).
   */
  moved: boolean;
};

function publicClient() {
  return createClient<Database>(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
  });
}

function publicUrl(supabase: ReturnType<typeof publicClient>, path: string) {
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  return data.publicUrl;
}

async function getAdmin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

async function assertAdmin(userId: string) {
  const { requireAdminMfa } = await import("@/lib/admin-mfa.server");
  await requireAdminMfa(userId);
  const admin = await getAdmin();
  const { data, error } = await admin
    .from("user_roles")
    .select("user_id")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Forbidden: admin role required");
  return admin;
}

const DEFAULT_SETTINGS: HomeSettings = {
  cta_label: "",
  cta_subtitle: "",
  cta_url: "",
  cta_caption: "",
  lock_flashcards: false,
  lock_mcq: false,
  lock_mcq_practice: false,
  lock_saathi: false,
  lock_cta: false,
  hide_app_store: false,
  hide_google_play: false,
  hide_flashcards: false,
  hide_mcq_practice: false,
  hide_mcq: false,
  hide_saathi: false,
  hide_atlas: false,
  hide_current_affairs: false,
  hide_answer_writing: true,
};

export const getHomeData = createServerFn({ method: "GET" }).handler(
  async (): Promise<HomeData> => {
    const supabase = publicClient();
    const COLS =
      "cta_label, cta_subtitle, cta_url, cta_caption, lock_flashcards, lock_mcq, lock_mcq_practice, lock_saathi, lock_cta, hide_app_store, hide_google_play, hide_flashcards, hide_mcq_practice, hide_mcq, hide_saathi";
    const readSettings = async () => {
      let cols: OptionalColumn[] = [...OPTIONAL_COLUMNS];
      for (;;) {
        const r = await supabase
          .from("home_settings")
          .select([COLS, ...cols].join(", "))
          .eq("id", 1)
          .maybeSingle();
        const missing = r.error && missingColumn(r.error.message, cols);
        if (!missing) return r;
        cols = cols.filter((c) => c !== missing);
      }
    };
    const { readHandover } = await import("@/lib/ras-handover.functions");
    const [{ data: banners, error: bErr }, { data: settings, error: sErr }, handover] =
      await Promise.all([
        supabase
          .from("home_banners")
          .select("id, storage_path, order_index")
          .order("order_index", { ascending: true })
          .order("created_at", { ascending: true }),
        readSettings(),
        readHandover(),
      ]);
    if (bErr) throw new Error(bErr.message);
    if (sErr) throw new Error(sErr.message);
    return {
      banners: (banners ?? []).map((b) => ({
        id: b.id,
        storage_path: b.storage_path,
        order_index: b.order_index,
        url: publicUrl(supabase, b.storage_path),
      })),
      settings: { ...DEFAULT_SETTINGS, ...((settings as Partial<HomeSettings> | null) ?? {}) },
      moved: handover.on,
    };
  },
);

export const uploadHomeBanner = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        filename: z.string().min(1),
        contentType: z.string().min(1),
        dataBase64: z.string().min(1),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const admin = await assertAdmin(context.userId);
    const { bytes, contentType, ext } = (await imgs()).validateImageUpload(
      data.contentType,
      data.dataBase64,
      8 * 1024 * 1024,
    );
    const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error: upErr } = await admin.storage
      .from(BUCKET)
      .upload(path, bytes, { upsert: false, contentType, cacheControl: "31536000" });
    if (upErr) throw new Error(upErr.message);
    const { data: maxRow } = await admin
      .from("home_banners")
      .select("order_index")
      .order("order_index", { ascending: false })
      .limit(1)
      .maybeSingle();
    const nextOrder = (maxRow?.order_index ?? -1) + 1;
    const { error: insErr } = await admin
      .from("home_banners")
      .insert({ storage_path: path, order_index: nextOrder });
    if (insErr) throw new Error(insErr.message);
    return { ok: true };
  });

export const deleteHomeBanner = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const admin = await assertAdmin(context.userId);
    const { data: row, error: rErr } = await admin
      .from("home_banners")
      .select("storage_path")
      .eq("id", data.id)
      .maybeSingle();
    if (rErr) throw new Error(rErr.message);
    if (row?.storage_path) {
      await admin.storage.from(BUCKET).remove([row.storage_path]);
    }
    const { error: dErr } = await admin.from("home_banners").delete().eq("id", data.id);
    if (dErr) throw new Error(dErr.message);
    return { ok: true };
  });

export const reorderHomeBanners = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ ids: z.array(z.string().uuid()).min(1) }).parse(d))
  .handler(async ({ data, context }) => {
    const admin = await assertAdmin(context.userId);
    for (let i = 0; i < data.ids.length; i++) {
      const { error } = await admin
        .from("home_banners")
        .update({ order_index: i })
        .eq("id", data.ids[i]);
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

export const updateHomeSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        cta_label: z.string().max(80).default(""),
        cta_subtitle: z.string().max(120).default(""),
        cta_url: z.string().max(2000).default(""),
        cta_caption: z.string().max(200).default(""),
        lock_flashcards: z.boolean(),
        lock_mcq: z.boolean(),
        lock_mcq_practice: z.boolean(),
        lock_saathi: z.boolean(),
        lock_cta: z.boolean(),
        hide_app_store: z.boolean(),
        hide_google_play: z.boolean(),
        hide_flashcards: z.boolean().optional(),
        hide_mcq_practice: z.boolean().optional(),
        hide_mcq: z.boolean().optional(),
        hide_saathi: z.boolean().optional(),
        hide_atlas: z.boolean().optional(),
        hide_current_affairs: z.boolean().optional(),
        hide_answer_writing: z.boolean().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const admin = await assertAdmin(context.userId);
    const patch = {
      cta_label: data.cta_label.trim(),
      cta_subtitle: data.cta_subtitle.trim(),
      cta_url: data.cta_url.trim(),
      cta_caption: data.cta_caption.trim(),
      lock_flashcards: data.lock_flashcards,
      lock_mcq: data.lock_mcq,
      lock_mcq_practice: data.lock_mcq_practice,
      lock_saathi: data.lock_saathi,
      lock_cta: data.lock_cta,
      hide_app_store: data.hide_app_store,
      hide_google_play: data.hide_google_play,
      hide_flashcards: data.hide_flashcards,
      hide_mcq_practice: data.hide_mcq_practice,
      hide_mcq: data.hide_mcq,
      hide_saathi: data.hide_saathi,
      ...(data.hide_atlas !== undefined ? { hide_atlas: data.hide_atlas } : {}),
      ...(data.hide_current_affairs !== undefined
        ? { hide_current_affairs: data.hide_current_affairs }
        : {}),
      ...(data.hide_answer_writing !== undefined
        ? { hide_answer_writing: data.hide_answer_writing }
        : {}),
      updated_at: new Date().toISOString(),
    };
    // Columns the database doesn't have yet are left out of the save.
    const row: Record<string, unknown> = { ...patch };
    let { error } = await admin
      .from("home_settings")
      .update(row as never)
      .eq("id", 1);
    for (;;) {
      const missing = error && missingColumn(error.message, OPTIONAL_COLUMNS);
      if (!missing || !(missing in row)) break;
      delete row[missing];
      ({ error } = await admin
        .from("home_settings")
        .update(row as never)
        .eq("id", 1));
    }
    if (error) throw new Error(error.message);
    return { ok: true };
  });
