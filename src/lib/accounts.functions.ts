// Student accounts: Telegram sign-in, account details and Telegram linking.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { AccountInfo, TelegramSignIn } from "@/lib/accounts.server";
import type { LinkResult } from "../../supabase/functions/_shared/tg-link.ts";

const server = () => import("@/lib/accounts.server");

const initDataInput = z.object({ initData: z.string().min(1).max(8192) });

// Inside the Telegram mini app: a one-time token for the linked account, if any.
// With create, a Telegram user without an account gets one.
export const telegramSignIn = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    initDataInput
      .extend({
        create: z.boolean().default(false),
        // The account this browser is already signed in to, so no new token is made.
        current_user_id: z.string().uuid().nullable().default(null),
      })
      .parse(d),
  )
  .handler(async ({ data }): Promise<TelegramSignIn> =>
    (await server()).telegramSignIn(data.initData, data.create, data.current_user_id),
  );

export const getAccount = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AccountInfo> =>
    (await server()).accountInfo(context.userId),
  );

// Inside the mini app while signed in: connect this Telegram to the account.
export const linkTelegramHere = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => initDataInput.parse(d))
  .handler(async ({ data, context }): Promise<LinkResult> =>
    (await server()).linkTelegramHere(context.userId, data.initData),
  );

// In a normal browser: a bot link that connects whoever opens it.
export const createTelegramLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => (await server()).createLinkCode(context.userId));

export const unlinkTelegram = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await (await server()).unlinkTelegram(context.userId);
    return { ok: true };
  });

// Deletes the signed-in student's account for good. The student types DELETE to
// confirm; staff and admins are refused (the admin removes their role first).
export const deleteAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ confirm: z.literal("DELETE") }).parse(d))
  .handler(async ({ context }) => {
    const { deleteMyAccount } = await import("@/lib/account-delete.server");
    await deleteMyAccount(context.userId);
    return { deleted: true };
  });
