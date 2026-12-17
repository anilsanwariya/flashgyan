// Server-only: the chat on each copy between the student and the team (the
// copy's evaluator and the mentors), and students' ratings of their checking.
// Tables come from migration 20261231210000_answer_writing_subjects_chat_ratings.sql;
// before it runs, chats and ratings say they aren't switched on yet.
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { studentNames } from "@/lib/aw-plans.server";
import { EXTRAS_MIGRATION_NEEDED } from "@/lib/aw-copy-extras.server";
import { siteUrl, staffNameMap, staffRow, tellStudent } from "@/lib/aw-staff.server";
import {
  CHAT_MAX_CHARS,
  CHAT_MAX_MESSAGES,
  canRate,
  chatClosesAt,
  chatNotice,
  chatOpen,
} from "@/lib/aw-copy-rules";
import type { CopyStatus } from "@/lib/aw-copies";

const db = supabaseAdmin as unknown as SupabaseClient;

// A table from the migration isn't there yet (Postgres or PostgREST).
function missing(message: string | undefined) {
  return Boolean(message && /does not exist|schema cache/i.test(message));
}

function fail(error: { message: string } | null | undefined): never {
  throw new Error(missing(error?.message) ? EXTRAS_MIGRATION_NEEDED : (error?.message ?? "Failed"));
}

type ChatCopy = {
  id: string;
  code: string;
  user_id: string;
  title: string;
  status: CopyStatus;
  checked_at: string | null;
  evaluator_id: string | null;
};

const CHAT_COPY_COLS = "id, code, user_id, title, status, checked_at, evaluator_id";

// Who is asking about a copy: its student, or staff who can talk about it (the
// evaluator who has or had it, or any mentor). Anyone else finds no copy.
async function access(
  userId: string,
  copyId: string,
): Promise<{ copy: ChatCopy; side: "student" | "staff" }> {
  const { data, error } = await db
    .from("aw_copies")
    .select(CHAT_COPY_COLS)
    .eq("id", copyId)
    .maybeSingle();
  if (error) fail(error);
  const copy = data as ChatCopy | null;
  if (!copy) throw new Error("Copy not found");
  if (copy.user_id === userId) return { copy, side: "student" };
  const me = await staffRow(userId).catch(() => null);
  if (me?.active && (me.role === "mentor" || copy.evaluator_id === userId)) {
    return { copy, side: "staff" };
  }
  throw new Error("Copy not found");
}

// ---------- Chat ----------

export type ChatMessage = {
  id: string;
  side: "student" | "staff";
  sender: string;
  mine: boolean;
  body: string;
  created_at: string;
};

export type ChatThread = {
  ready: boolean;
  open: boolean;
  closes_at: string | null;
  messages: ChatMessage[];
  full: boolean;
};

type MessageRow = {
  id: string;
  copy_id: string;
  sender_id: string;
  side: "student" | "staff";
  body: string;
  created_at: string;
};

async function markSeen(copyId: string, userId: string) {
  await db
    .from("aw_chat_seen")
    .upsert(
      { copy_id: copyId, user_id: userId, seen_at: new Date().toISOString() },
      { onConflict: "copy_id,user_id" },
    );
}

// A copy's messages, oldest first; reading them marks them seen.
export async function chatThread(userId: string, copyId: string): Promise<ChatThread> {
  const { copy, side } = await access(userId, copyId);
  const closes = chatClosesAt(copy);
  const { data, error } = await db
    .from("aw_messages")
    .select("id, copy_id, sender_id, side, body, created_at")
    .eq("copy_id", copyId)
    .order("created_at")
    .limit(CHAT_MAX_MESSAGES);
  if (error) {
    if (missing(error.message))
      return { ready: false, open: false, closes_at: null, messages: [], full: false };
    fail(error);
  }
  const rows = (data ?? []) as MessageRow[];
  const [staffNames, students] = await Promise.all([
    staffNameMap(),
    studentNames([...new Set(rows.filter((r) => r.side === "student").map((r) => r.sender_id))]),
  ]);
  await markSeen(copyId, userId);
  return {
    ready: true,
    open: chatOpen(copy),
    closes_at: closes ? closes.toISOString() : null,
    full: rows.length >= CHAT_MAX_MESSAGES,
    messages: rows.map((r) => ({
      id: r.id,
      side: r.side,
      mine: r.sender_id === userId,
      sender:
        r.side === "staff"
          ? staffNames.get(r.sender_id) || "Evaluator"
          : side === "student"
            ? "You"
            : students.get(r.sender_id) || "Student",
      body: r.body,
      created_at: r.created_at,
    })),
  };
}

export async function sendChat(userId: string, copyId: string, body: string): Promise<ChatThread> {
  const { copy, side } = await access(userId, copyId);
  const text = body.trim();
  if (!text) throw new Error("Write a message first.");
  if (text.length > CHAT_MAX_CHARS)
    throw new Error(`A message can be up to ${CHAT_MAX_CHARS} characters.`);
  if (!chatOpen(copy)) {
    throw new Error(
      copy.status === "rejected" || copy.status === "draft"
        ? "This copy has no chat."
        : "The chat on this copy has closed.",
    );
  }
  const { count, error: countError } = await db
    .from("aw_messages")
    .select("id", { count: "exact", head: true })
    .eq("copy_id", copyId);
  if (countError) fail(countError);
  if ((count ?? 0) >= CHAT_MAX_MESSAGES)
    throw new Error("This chat is full. Ask for a call with a mentor instead.");
  const { error } = await db
    .from("aw_messages")
    .insert({ copy_id: copyId, sender_id: userId, side, body: text });
  if (error) fail(error);
  if (side === "staff") {
    const name = (await staffNameMap()).get(userId) || "Your evaluator";
    await tellStudent(
      copy.user_id,
      chatNotice(copy.code, name, text, `${siteUrl()}/answer-writing`),
    ).catch((e) => console.warn("answer writing: chat message failed", (e as Error).message));
  }
  return chatThread(userId, copyId);
}

// Messages from the other side not yet seen, per copy, for these copies.
async function unreadFor(
  userId: string,
  copyIds: string[],
  from: "student" | "staff",
): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (!copyIds.length) return out;
  const [msgs, seen] = await Promise.all([
    db
      .from("aw_messages")
      .select("copy_id, created_at")
      .eq("side", from)
      .in("copy_id", copyIds)
      .limit(5000),
    db.from("aw_chat_seen").select("copy_id, seen_at").eq("user_id", userId).in("copy_id", copyIds),
  ]);
  if (msgs.error || seen.error) {
    if (missing(msgs.error?.message ?? seen.error?.message)) return out;
    fail(msgs.error ?? seen.error);
  }
  const seenAt = new Map(
    ((seen.data ?? []) as { copy_id: string; seen_at: string }[]).map((s) => [
      s.copy_id,
      s.seen_at,
    ]),
  );
  for (const m of (msgs.data ?? []) as { copy_id: string; created_at: string }[]) {
    const at = seenAt.get(m.copy_id);
    if (!at || m.created_at > at) out.set(m.copy_id, (out.get(m.copy_id) ?? 0) + 1);
  }
  return out;
}

// The team's unseen messages on each of the student's copies.
export function studentUnread(userId: string, copyIds: string[]) {
  return unreadFor(userId, copyIds, "staff");
}

export type InboxItem = {
  copy_id: string;
  code: string;
  title: string;
  student: string;
  status: CopyStatus;
  last_at: string;
  last_body: string;
  last_side: "student" | "staff";
  unread: number;
  open: boolean;
};

// Staff: copies with a chat they can see (their own copies; mentors, all),
// the ones with unseen student messages first.
export async function staffInbox(userId: string): Promise<{ ready: boolean; items: InboxItem[] }> {
  const me = await staffRow(userId).catch(() => null);
  if (!me?.active) throw new Error("This page is for answer checking staff.");
  const since = new Date(Date.now() - 60 * 86_400_000).toISOString();
  const { data, error } = await db
    .from("aw_messages")
    .select("copy_id, side, body, created_at")
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(3000);
  if (error) {
    if (missing(error.message)) return { ready: false, items: [] };
    fail(error);
  }
  const msgs = (data ?? []) as Omit<MessageRow, "id" | "sender_id">[];
  const latest = new Map<string, (typeof msgs)[number]>();
  for (const m of msgs) if (!latest.has(m.copy_id)) latest.set(m.copy_id, m);
  if (!latest.size) return { ready: true, items: [] };

  let cq = db
    .from("aw_copies")
    .select(CHAT_COPY_COLS)
    .in("id", [...latest.keys()]);
  if (me.role !== "mentor") cq = cq.eq("evaluator_id", userId);
  const { data: copies, error: copyError } = await cq;
  if (copyError) fail(copyError);
  const list = (copies ?? []) as ChatCopy[];
  const [unread, names] = await Promise.all([
    unreadFor(
      userId,
      list.map((c) => c.id),
      "student",
    ),
    studentNames([...new Set(list.map((c) => c.user_id))]),
  ]);
  const items = list.map((c) => {
    const m = latest.get(c.id)!;
    return {
      copy_id: c.id,
      code: c.code,
      title: c.title,
      student: names.get(c.user_id) ?? c.user_id.slice(0, 8),
      status: c.status,
      last_at: m.created_at,
      last_body: m.body.slice(0, 140),
      last_side: m.side,
      unread: unread.get(c.id) ?? 0,
      open: chatOpen(c),
    };
  });
  items.sort((a, b) =>
    Boolean(a.unread) !== Boolean(b.unread)
      ? a.unread
        ? -1
        : 1
      : b.last_at.localeCompare(a.last_at),
  );
  return { ready: true, items: items.slice(0, 60) };
}

// ---------- Ratings ----------

export type MyRating = { stars: number; comment: string; updated_at: string };

export async function myRatings(userId: string, copyIds: string[]): Promise<Map<string, MyRating>> {
  const out = new Map<string, MyRating>();
  if (!copyIds.length) return out;
  const { data, error } = await db
    .from("aw_ratings")
    .select("copy_id, stars, comment, updated_at")
    .eq("user_id", userId)
    .in("copy_id", copyIds);
  if (error) {
    if (missing(error.message)) return out;
    fail(error);
  }
  for (const r of (data ?? []) as (MyRating & { copy_id: string })[]) {
    out.set(r.copy_id, { stars: r.stars, comment: r.comment, updated_at: r.updated_at });
  }
  return out;
}

// A student rates the checking of their own checked copy (or changes their
// rating) for RATING_DAYS after it comes back.
export async function rateCopy(
  userId: string,
  copyId: string,
  stars: number,
  comment: string,
): Promise<MyRating> {
  const { data, error } = await db
    .from("aw_copies")
    .select(CHAT_COPY_COLS)
    .eq("id", copyId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) fail(error);
  const copy = data as ChatCopy | null;
  if (!copy) throw new Error("Copy not found");
  if (!canRate(copy)) {
    throw new Error(
      copy.status === "checked"
        ? "Ratings close a week after a copy comes back."
        : "You can rate a copy once it's checked.",
    );
  }
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) throw new Error("Pick 1 to 5 stars.");
  const now = new Date().toISOString();
  const { data: saved, error: saveError } = await db
    .from("aw_ratings")
    .upsert(
      {
        copy_id: copyId,
        user_id: userId,
        evaluator_id: copy.evaluator_id,
        stars,
        comment: comment.trim().slice(0, 1000),
        updated_at: now,
      },
      { onConflict: "copy_id" },
    )
    .select("stars, comment, updated_at")
    .single();
  if (saveError) fail(saveError);
  return saved as MyRating;
}
