// Student accounts in the browser: the signed-in Supabase user, Telegram
// auto sign-in, and the sign-in actions shared by the account page and the
// features that need an account.
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { telegramSignIn } from "@/lib/accounts.functions";
import { getTelegramWebApp } from "@/lib/telegram-env";

type TelegramWebApp = {
  initData?: string;
  openLink?: (url: string, options?: { try_instant_view?: boolean }) => void;
  openTelegramLink?: (url: string) => void;
};

export function telegramWebApp(): TelegramWebApp | null {
  return getTelegramWebApp() as TelegramWebApp | null;
}

export type StudentUser = { id: string; email: string | null };

export function useStudentUser(): { loading: boolean; user: StudentUser | null } {
  const [state, setState] = useState<{ loading: boolean; user: StudentUser | null }>({
    loading: true,
    user: null,
  });
  useEffect(() => {
    let cancelled = false;
    const set = (u: { id: string; email?: string | null } | null | undefined) => {
      if (!cancelled)
        setState({ loading: false, user: u ? { id: u.id, email: u.email ?? null } : null });
    };
    void supabase.auth.getSession().then(({ data }) => set(data.session?.user));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => set(session?.user));
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);
  return state;
}

// Inside Telegram: signs in to the account linked to this Telegram user. With
// create, makes a Telegram-only account when there is none. Returns whether a
// student is signed in afterwards.
export async function signInWithTelegram(create: boolean): Promise<boolean> {
  const tg = telegramWebApp();
  if (!tg?.initData) return false;
  const { data } = await supabase.auth.getSession();
  const res = await telegramSignIn({
    data: { initData: tg.initData, create, current_user_id: data.session?.user.id ?? null },
  });
  if (res.status !== "signed_in") return false;
  if (!res.token_hash) return true;
  const { error } = await supabase.auth.verifyOtp({
    token_hash: res.token_hash,
    type: "magiclink",
  });
  if (error) throw error;
  return true;
}

// Google sign-in. Google refuses to sign in inside Telegram's in-app browser,
// so there the account page opens in the phone's browser instead.
// Where to go after signing in: a path on this site from ?next=, else none.
export function nextPath(): string | null {
  if (typeof window === "undefined") return null;
  const next = new URLSearchParams(window.location.search).get("next");
  return next && next.startsWith("/") && !next.startsWith("//") ? next : null;
}

// The account page, coming back to `next` after signing in.
export function accountHref(next?: string | null) {
  return next ? `/account?next=${encodeURIComponent(next)}` : "/account";
}

export async function signInWithGoogle(returnPath = accountHref(nextPath())) {
  const tg = telegramWebApp();
  if (tg) {
    const next = nextPath();
    tg.openLink?.(
      `${window.location.origin}/account?google=1${next ? `&next=${encodeURIComponent(next)}` : ""}`,
    );
    return;
  }
  const result = await lovable.auth.signInWithOAuth("google", {
    redirect_uri: `${window.location.origin}${returnPath}`,
  });
  if (result.error) throw result.error;
  if (result.redirected) return;
}

// Mounted once at the root: a linked Telegram user opening the mini app is
// signed in to their account. Never creates an account and never blocks the page.
export function TelegramAutoSignIn() {
  useEffect(() => {
    if (!telegramWebApp()) return;
    signInWithTelegram(false).catch((e) => console.warn("Telegram sign-in skipped", e));
  }, []);
  return null;
}
