// Server-only: RAS Mains test series. Each series is sold on its own through a
// hidden aw_plans row, so purchases use the plans' checkout, webhook and sales.
// Tables come from migration 20261231160000_answer_writing_test_series.sql;
// before it runs, no series show and the admin section asks for it.
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  myAnswerWriting,
  paymentsReady,
  type Plan,
  type Subscription,
} from "@/lib/aw-plans.server";
import {
  canSend,
  resultsOut,
  standing,
  testPhase,
  type Standing,
  type TestPhase,
} from "@/lib/aw-series";
import type { CopyStatus } from "@/lib/aw-copies";

// The aw_ tables aren't in the generated types until Lovable regenerates them.
const db = supabaseAdmin as unknown as SupabaseClient;
const store = () => supabaseAdmin.storage.from("aw-copies");

export const SERIES_MIGRATION_NEEDED =
  "Test series aren't switched on yet (run the 20261231160000_answer_writing_test_series migration).";

function isMissing(message: string | undefined) {
  return Boolean(message && /aw_(series|tests)|test_id|schema cache|does not exist/i.test(message));
}

function fail(error: { message: string } | null | undefined): never {
  throw new Error(
    isMissing(error?.message) ? SERIES_MIGRATION_NEEDED : (error?.message ?? "Failed"),
  );
}

type SeriesRow = {
  id: string;
  name: string;
  description: string;
  plan_id: string;
  position: number;
};

export type Test = {
  id: string;
  series_id: string;
  title: string;
  instructions: string;
  paper_path: string | null;
  model_answer_path: string | null;
  discussion_url: string | null;
  max_marks: number;
  opens_at: string;
  due_at: string;
  position: number;
};

const SERIES_COLS = "id, name, description, plan_id, position";
const TEST_COLS =
  "id, series_id, title, instructions, paper_path, model_answer_path, discussion_url, max_marks, opens_at, due_at, position";
const PLAN_COLS =
  "id, name, description, price_paise, validity_days, daily_answers, paper_credits, call_credits, ai_precheck, ai_audit, on_sale, position";

async function signed(path: string | null, seconds = 3600) {
  if (!path) return null;
  const { data } = await store().createSignedUrl(path, seconds);
  return data?.signedUrl ?? null;
}

async function allSeries(): Promise<{ series: SeriesRow[]; plans: Map<string, Plan> } | null> {
  const { data, error } = await db.from("aw_series").select(SERIES_COLS).order("position");
  if (error) {
    if (isMissing(error.message)) return null;
    fail(error);
  }
  const series = (data ?? []) as SeriesRow[];
  const plans = new Map<string, Plan>();
  if (series.length) {
    const { data: p, error: e } = await db
      .from("aw_plans")
      .select(PLAN_COLS)
      .in(
        "id",
        series.map((s) => s.plan_id),
      );
    if (e) fail(e);
    for (const row of (p ?? []) as Plan[]) plans.set(row.id, row);
  }
  return { series, plans };
}

async function testsOf(seriesIds: string[]): Promise<Test[]> {
  if (!seriesIds.length) return [];
  const { data, error } = await db
    .from("aw_tests")
    .select(TEST_COLS)
    .in("series_id", seriesIds)
    .order("opens_at")
    .order("position");
  if (error) fail(error);
  return (data ?? []) as Test[];
}

// ---------- Public ----------

export type SeriesOnSale = {
  id: string;
  name: string;
  description: string;
  plan_id: string;
  price_paise: number;
  validity_days: number;
  tests: { title: string; opens_at: string; due_at: string }[];
};

export async function seriesOnSale(): Promise<{
  ready: boolean;
  payments: boolean;
  series: SeriesOnSale[];
}> {
  const all = await allSeries();
  if (!all) return { ready: false, payments: paymentsReady(), series: [] };
  const selling = all.series.filter((s) => all.plans.get(s.plan_id)?.on_sale);
  const tests = await testsOf(selling.map((s) => s.id));
  return {
    ready: true,
    payments: paymentsReady(),
    series: selling.map((s) => {
      const p = all.plans.get(s.plan_id)!;
      return {
        id: s.id,
        name: s.name,
        description: s.description,
        plan_id: s.plan_id,
        price_paise: p.price_paise,
        validity_days: p.validity_days,
        tests: tests
          .filter((t) => t.series_id === s.id)
          .map((t) => ({ title: t.title, opens_at: t.opens_at, due_at: t.due_at })),
      };
    }),
  };
}

// ---------- Students ----------

export type MyTestCopy = {
  id: string;
  code: string;
  status: CopyStatus;
  marks: number | null;
  max_marks: number | null;
  feedback: string;
};

export type MyTest = {
  id: string;
  title: string;
  instructions: string;
  max_marks: number;
  opens_at: string;
  due_at: string;
  phase: TestPhase;
  results_out: boolean;
  // Links only when the student may have them: the paper once it opens, the
  // model answer once results are out.
  paper_url: string | null;
  model_answer_url: string | null;
  discussion_url: string | null;
  copy: MyTestCopy | null;
  standing: (Standing & { still_checking: number }) | null;
};

export type MySeries = {
  id: string;
  name: string;
  description: string;
  ends_at: string | null;
  tests: MyTest[];
};

type CopyRow = MyTestCopy & { test_id: string; user_id: string; created_at: string };

export async function mySeries(userId: string): Promise<{ ready: boolean; series: MySeries[] }> {
  const all = await allSeries();
  if (!all) return { ready: false, series: [] };
  const mine = await myAnswerWriting(userId);
  const subByPlan = new Map(mine.active.map((s) => [s.plan_id, s]));
  const owned = all.series.filter((s) => subByPlan.has(s.plan_id));
  if (!owned.length) return { ready: true, series: [] };

  const tests = await testsOf(owned.map((s) => s.id));
  const { data: c, error } = await db
    .from("aw_copies")
    .select("id, code, status, marks, max_marks, feedback, test_id, user_id, created_at")
    .eq("user_id", userId)
    .eq("kind", "test")
    .in("test_id", tests.map((t) => t.id).concat("00000000-0000-0000-0000-000000000000"));
  if (error) fail(error);
  const copies = new Map(((c ?? []) as CopyRow[]).map((r) => [r.test_id, r]));

  // Everyone's checked marks for the tests whose results are out and which
  // this student has a checked copy for.
  const ranked = tests.filter((t) => resultsOut(t) && copies.get(t.id)?.status === "checked");
  const marksByTest = new Map<string, number[]>();
  const pendingByTest = new Map<string, number>();
  if (ranked.length) {
    const { data: rows, error: e } = await db
      .from("aw_copies")
      .select("test_id, status, marks")
      .eq("kind", "test")
      .in(
        "test_id",
        ranked.map((t) => t.id),
      )
      .in("status", ["submitted", "checking", "review", "checked"]);
    if (e) fail(e);
    for (const r of (rows ?? []) as {
      test_id: string;
      status: CopyStatus;
      marks: number | null;
    }[]) {
      if (r.status === "checked" && r.marks !== null) {
        const list = marksByTest.get(r.test_id) ?? [];
        list.push(Number(r.marks));
        marksByTest.set(r.test_id, list);
      } else if (r.status !== "checked") {
        pendingByTest.set(r.test_id, (pendingByTest.get(r.test_id) ?? 0) + 1);
      }
    }
  }

  const view = async (t: Test): Promise<MyTest> => {
    const phase = testPhase(t);
    const out = resultsOut(t);
    const copy = copies.get(t.id) ?? null;
    const checked = copy?.status === "checked";
    const marks = checked && copy?.marks !== null ? Number(copy!.marks) : null;
    return {
      id: t.id,
      title: t.title,
      instructions: t.instructions,
      max_marks: t.max_marks,
      opens_at: t.opens_at,
      due_at: t.due_at,
      phase,
      results_out: out,
      paper_url: phase === "upcoming" ? null : await signed(t.paper_path),
      model_answer_url: out ? await signed(t.model_answer_path) : null,
      discussion_url: out ? t.discussion_url : null,
      copy:
        copy && copy.status !== "draft"
          ? {
              id: copy.id,
              code: copy.code,
              status: copy.status,
              // Marks and feedback show once a mentor has approved them.
              marks,
              max_marks: copy.max_marks === null ? null : Number(copy.max_marks),
              feedback: checked ? copy.feedback : "",
            }
          : null,
      standing:
        out && marks !== null && marksByTest.get(t.id)?.length
          ? {
              ...standing(marksByTest.get(t.id)!, marks),
              still_checking: pendingByTest.get(t.id) ?? 0,
            }
          : null,
    };
  };

  return {
    ready: true,
    series: await Promise.all(
      owned.map(async (s) => ({
        id: s.id,
        name: s.name,
        description: s.description,
        ends_at: subByPlan.get(s.plan_id)?.ends_at ?? null,
        tests: await Promise.all(tests.filter((t) => t.series_id === s.id).map(view)),
      })),
    ),
  };
}

// The test a student is sending an answer sheet for, if they may: they have
// the series, and it is open (or in its grace, for a copy started in time).
export async function testForStudent(
  active: Subscription[],
  testId: string,
  startedAt: string | null,
): Promise<{ test: Test; title: string; subscription_id: string }> {
  const { data, error } = await db
    .from("aw_tests")
    .select(TEST_COLS)
    .eq("id", testId)
    .maybeSingle();
  if (error) fail(error);
  const test = data as Test | null;
  if (!test) throw new Error("Test not found");
  const { data: s, error: e } = await db
    .from("aw_series")
    .select(SERIES_COLS)
    .eq("id", test.series_id)
    .maybeSingle();
  if (e) fail(e);
  const series = s as SeriesRow | null;
  const sub = series && active.find((a) => a.plan_id === series.plan_id);
  if (!series || !sub) throw new Error("This test is part of a series you don't have.");
  if (!canSend(test, startedAt)) {
    throw new Error(
      testPhase(test) === "upcoming"
        ? "This test hasn't opened yet."
        : "The deadline for this test has passed.",
    );
  }
  return { test, title: `${series.name} · ${test.title}`, subscription_id: sub.id };
}

// ---------- Admin (callers check the admin role first) ----------

export type AdminSeries = {
  id: string;
  name: string;
  description: string;
  plan_id: string;
  position: number;
  price_paise: number;
  validity_days: number;
  on_sale: boolean;
  ai_precheck: boolean;
  ai_audit: boolean;
  buyers: number;
  tests: (Test & {
    paper_url: string | null;
    model_answer_url: string | null;
    sent: number;
    checked: number;
    average: number | null;
  })[];
};

export async function adminSeries(): Promise<{ ready: boolean; series: AdminSeries[] }> {
  const all = await allSeries();
  if (!all) return { ready: false, series: [] };
  const tests = await testsOf(all.series.map((s) => s.id));
  const [copies, subs] = await Promise.all([
    tests.length
      ? db
          .from("aw_copies")
          .select("test_id, status, marks")
          .eq("kind", "test")
          .neq("status", "draft")
          .in(
            "test_id",
            tests.map((t) => t.id),
          )
      : Promise.resolve({ data: [], error: null }),
    all.series.length
      ? db
          .from("aw_subscriptions")
          .select("plan_id, status")
          .in(
            "plan_id",
            all.series.map((s) => s.plan_id),
          )
          .neq("status", "pending")
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (copies.error) fail(copies.error);
  if (subs.error) fail(subs.error);
  const rows = (copies.data ?? []) as {
    test_id: string;
    status: CopyStatus;
    marks: number | null;
  }[];
  const buyers = new Map<string, number>();
  for (const r of (subs.data ?? []) as { plan_id: string; status: string }[]) {
    if (r.status === "active" || r.status === "expired")
      buyers.set(r.plan_id, (buyers.get(r.plan_id) ?? 0) + 1);
  }
  return {
    ready: true,
    series: await Promise.all(
      all.series.map(async (s) => {
        const p = all.plans.get(s.plan_id);
        return {
          ...s,
          price_paise: p?.price_paise ?? 0,
          validity_days: p?.validity_days ?? 365,
          on_sale: p?.on_sale ?? false,
          ai_precheck: p?.ai_precheck ?? false,
          ai_audit: p?.ai_audit ?? true,
          buyers: buyers.get(s.plan_id) ?? 0,
          tests: await Promise.all(
            tests
              .filter((t) => t.series_id === s.id)
              .map(async (t) => {
                const mine = rows.filter((r) => r.test_id === t.id);
                const checked = mine.filter((r) => r.status === "checked" && r.marks !== null);
                return {
                  ...t,
                  paper_url: await signed(t.paper_path),
                  model_answer_url: await signed(t.model_answer_path),
                  sent: mine.length,
                  checked: checked.length,
                  average: checked.length
                    ? Math.round(
                        (checked.reduce((n, r) => n + Number(r.marks), 0) / checked.length) * 10,
                      ) / 10
                    : null,
                };
              }),
          ),
        };
      }),
    ),
  };
}

export type SeriesInput = {
  id?: string;
  name: string;
  description: string;
  price_paise: number;
  validity_days: number;
  on_sale: boolean;
  ai_precheck: boolean;
  ai_audit: boolean;
  position: number;
};

// Saves a series and its hidden plan (the price, validity and sale state).
export async function saveSeries(input: SeriesInput): Promise<{ id: string }> {
  const now = new Date().toISOString();
  const plan = {
    name: input.name.trim(),
    description: input.description.trim(),
    price_paise: input.price_paise,
    validity_days: input.validity_days,
    daily_answers: 0,
    paper_credits: 0,
    call_credits: 0,
    ai_precheck: input.ai_precheck,
    ai_audit: input.ai_audit,
    on_sale: input.on_sale,
    position: 1000 + input.position,
    updated_at: now,
  };
  const fields = {
    name: plan.name,
    description: plan.description,
    position: input.position,
    updated_at: now,
  };
  if (input.id) {
    const { data, error } = await db
      .from("aw_series")
      .update(fields)
      .eq("id", input.id)
      .select(SERIES_COLS)
      .single();
    if (error || !data) fail(error);
    const { error: e } = await db
      .from("aw_plans")
      .update(plan)
      .eq("id", (data as SeriesRow).plan_id);
    if (e) fail(e);
    return { id: input.id };
  }
  // The table must exist before the plan is made, or a plan would show for sale.
  const check = await db.from("aw_series").select("id").limit(1);
  if (check.error) fail(check.error);
  // Off sale until the series points at it, so it never shows as a plan.
  const { data: p, error: pe } = await db
    .from("aw_plans")
    .insert({ ...plan, on_sale: false })
    .select("id")
    .single();
  if (pe || !p) fail(pe);
  const planId = (p as { id: string }).id;
  const { data, error } = await db
    .from("aw_series")
    .insert({ ...fields, plan_id: planId })
    .select("id")
    .single();
  if (error || !data) {
    await db.from("aw_plans").delete().eq("id", planId);
    fail(error);
  }
  if (plan.on_sale) {
    const { error: e } = await db.from("aw_plans").update({ on_sale: true }).eq("id", planId);
    if (e) fail(e);
  }
  return { id: (data as { id: string }).id };
}

// A series someone bought stays (their purchase points at it); it is taken
// off sale instead.
export async function deleteSeries(id: string): Promise<"deleted" | "taken_off_sale"> {
  const { data, error } = await db.from("aw_series").select(SERIES_COLS).eq("id", id).maybeSingle();
  if (error) fail(error);
  const s = data as SeriesRow | null;
  if (!s) throw new Error("Series not found");
  const { count, error: ce } = await db
    .from("aw_subscriptions")
    .select("id", { count: "exact", head: true })
    .eq("plan_id", s.plan_id);
  if (ce) fail(ce);
  if (count) {
    const { error: e } = await db.from("aw_plans").update({ on_sale: false }).eq("id", s.plan_id);
    if (e) fail(e);
    return "taken_off_sale";
  }
  const files = (await testsOf([id])).flatMap((t) =>
    [t.paper_path, t.model_answer_path].filter(Boolean),
  ) as string[];
  const { error: e } = await db.from("aw_series").delete().eq("id", id);
  if (e) fail(e);
  await db.from("aw_plans").delete().eq("id", s.plan_id);
  if (files.length) await store().remove(files);
  return "deleted";
}

export type TestInput = Omit<Test, "id"> & { id?: string };

export async function saveTest(input: TestInput): Promise<Test> {
  if (Date.parse(input.due_at) <= Date.parse(input.opens_at))
    throw new Error("The deadline must be after the paper opens.");
  if (input.discussion_url && !/^https:\/\//i.test(input.discussion_url))
    throw new Error("The discussion link must start with https://");
  const { id, ...fields } = input;
  const row = {
    ...fields,
    title: fields.title.trim(),
    instructions: fields.instructions.trim(),
    discussion_url: fields.discussion_url?.trim() || null,
    updated_at: new Date().toISOString(),
  };
  let old: Test | null = null;
  if (id) {
    const { data } = await db.from("aw_tests").select(TEST_COLS).eq("id", id).maybeSingle();
    old = data as Test | null;
  }
  const q = id ? db.from("aw_tests").update(row).eq("id", id) : db.from("aw_tests").insert(row);
  const { data, error } = await q.select(TEST_COLS).single();
  if (error || !data) fail(error);
  // Files replaced by new uploads go.
  const gone = [old?.paper_path, old?.model_answer_path].filter(
    (p) => p && p !== row.paper_path && p !== row.model_answer_path,
  ) as string[];
  if (gone.length) await store().remove(gone);
  return data as Test;
}

// A test with answer sheets sent stays, so those copies keep it.
export async function deleteTest(id: string) {
  const { count, error } = await db
    .from("aw_copies")
    .select("id", { count: "exact", head: true })
    .eq("test_id", id)
    .neq("status", "draft");
  if (error) fail(error);
  if (count) throw new Error("Students have sent answer sheets for this test, so it stays.");
  const { data } = await db.from("aw_tests").select(TEST_COLS).eq("id", id).maybeSingle();
  const t = data as Test | null;
  const { error: e } = await db.from("aw_tests").delete().eq("id", id);
  if (e) fail(e);
  const files = [t?.paper_path, t?.model_answer_path].filter(Boolean) as string[];
  if (files.length) await store().remove(files);
}

export async function testUploadUrl() {
  const path = `tests/${crypto.randomUUID()}.pdf`;
  const up = await store().createSignedUploadUrl(path);
  if (up.error || !up.data) fail(up.error);
  return { path, token: up.data.token };
}
