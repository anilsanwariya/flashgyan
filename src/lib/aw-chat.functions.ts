// RAS Mains answer writing: the chat on each copy and students' ratings. Who
// may read or write a copy's chat is checked on the server: its student, its
// evaluator, or a mentor (aw_staff).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { ChatThread, InboxItem, MyRating } from "@/lib/aw-chat.server";
import { CHAT_MAX_CHARS } from "@/lib/aw-copy-rules";

const server = () => import("@/lib/aw-chat.server");
const copyId = z.object({ copy_id: z.string().uuid() });

export const getChat = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => copyId.parse(d))
  .handler(async ({ data, context }): Promise<ChatThread> =>
    (await server()).chatThread(context.userId, data.copy_id),
  );

export const sendChat = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    copyId.extend({ body: z.string().trim().min(1).max(CHAT_MAX_CHARS) }).parse(d),
  )
  .handler(async ({ data, context }): Promise<ChatThread> =>
    (await server()).sendChat(context.userId, data.copy_id, data.body),
  );

export const getChatInbox = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ ready: boolean; items: InboxItem[] }> =>
    (await server()).staffInbox(context.userId),
  );

export const rateCopy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    copyId
      .extend({
        stars: z.number().int().min(1).max(5),
        comment: z.string().max(1000).default(""),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<MyRating> =>
    (await server()).rateCopy(context.userId, data.copy_id, data.stars, data.comment),
  );
