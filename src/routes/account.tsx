import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { redirectIfMoved } from "@/lib/ras-handover";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Mail, Send } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  createTelegramLink,
  getAccount,
  linkTelegramHere,
  unlinkTelegram,
} from "@/lib/accounts.functions";
import {
  accountHref,
  nextPath,
  signInWithGoogle,
  signInWithTelegram,
  telegramWebApp,
  useStudentUser,
} from "@/hooks/use-student";
import { DeleteAccountCard } from "@/components/delete-account-card";
import { linkResultText } from "../../supabase/functions/_shared/tg-link.ts";

export const Route = createFileRoute("/account")({
  // TASK-025: moved to RAS Bandhu while the hand-over switch is on.
  beforeLoad: ({ location }) => redirectIfMoved(location),
  ssr: false,
  head: () => ({
    meta: [{ title: "Your account — FlashGyan" }, { name: "robots", content: "noindex" }],
  }),
  component: AccountPage,
});

type Mode = "signin" | "signup" | "forgot" | "reset" | "sent";

const field = "h-12 rounded-2xl bg-white/60 dark:bg-black/40 backdrop-blur-xl border-border/40";
const label = "text-xs font-bold uppercase tracking-widest text-muted-foreground";
const primary =
  "w-full h-12 rounded-2xl bg-primary text-primary-foreground font-bold disabled:opacity-60 active:scale-[0.98] transition-all";
const secondary =
  "w-full h-12 rounded-2xl border border-border/50 bg-white/60 dark:bg-black/30 font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60 active:scale-[0.98] transition-all";

const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");

// Student accounts: Google or email (verified) on the website; inside Telegram
// the account linked to this Telegram signs in by itself.
function AccountPage() {
  const { loading, user } = useStudentUser();
  const router = useRouter();
  // Came here to sign in for something else (?next=): go back once signed in.
  useEffect(() => {
    const next = nextPath();
    if (user && next && !recoveryLink()) router.history.push(next);
  }, [user, router]);
  return (
    <div className="min-h-dvh flex flex-col bg-gradient-to-br from-primary/10 via-background to-secondary/10">
      <header className="px-5 pt-6">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground/70 hover:text-foreground rounded-full h-10 px-4 bg-white/40 dark:bg-black/40 backdrop-blur-xl border border-border/30"
        >
          <ArrowLeft className="h-4 w-4" /> Home
        </Link>
      </header>
      <main className="flex-1 grid place-items-center px-4 py-6">
        <div className="w-full max-w-sm rounded-[32px] p-7 bg-white/50 dark:bg-black/40 backdrop-blur-3xl border border-border/30 shadow-[0_20px_60px_-15px_rgba(0,0,0,0.15)]">
          {loading ? (
            <div className="mx-auto h-8 w-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
          ) : user && !recoveryLink() ? (
            <SignedIn />
          ) : (
            <SignInForms />
          )}
        </div>
      </main>
    </div>
  );
}

function recoveryLink() {
  if (typeof window === "undefined") return false;
  return (
    new URLSearchParams(window.location.search).has("reset") ||
    window.location.hash.includes("type=recovery")
  );
}

function SignInForms() {
  const inTelegram = Boolean(telegramWebApp());
  const [mode, setMode] = useState<Mode>(() => (recoveryLink() ? "reset" : "signin"));
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setMode("reset");
    });
    // Opened from Telegram's "Continue with Google": go straight to Google.
    if (!inTelegram && new URLSearchParams(window.location.search).has("google")) {
      signInWithGoogle().catch((e) => toast.error(errText(e)));
    }
    return () => sub.subscription.unsubscribe();
  }, [inTelegram]);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusy(false);
    }
  }

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}${accountHref(nextPath())}`,
            data: { full_name: name.trim() || null },
          },
        });
        if (error) throw error;
        setMode("sent");
      } else if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/account?reset=1`,
        });
        if (error) throw error;
        toast.success("If that email has an account, a reset link is on its way.");
        setMode("signin");
      } else if (mode === "reset") {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        toast.success("Password changed");
        window.history.replaceState(null, "", "/account");
        setMode("signin");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) {
          throw new Error(
            /confirm/i.test(error.message)
              ? "Please verify your email first: open the link we sent you."
              : error.message,
          );
        }
      }
    });
  };

  if (mode === "sent") {
    return (
      <div className="text-center">
        <Mail className="mx-auto h-10 w-10 text-primary" />
        <h1 className="mt-3 text-xl font-extrabold">Check your email</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          We sent a link to <b>{email}</b>. Open it to verify your email and you're in.
        </p>
        <button type="button" className={`${secondary} mt-6`} onClick={() => setMode("signin")}>
          Back to sign in
        </button>
      </div>
    );
  }

  const titles: Record<Exclude<Mode, "sent">, string> = {
    signin: "Sign in",
    signup: "Create your account",
    forgot: "Reset your password",
    reset: "Set a new password",
  };

  return (
    <div>
      <h1 className="text-2xl font-extrabold tracking-tight">{titles[mode]}</h1>
      <p className="mt-1.5 text-sm text-muted-foreground">
        {mode === "signin" || mode === "signup"
          ? "Your account keeps your answer writing plans, copies and feedback in one place, on the website and in Telegram."
          : mode === "forgot"
            ? "Enter your email and we'll send you a link to set a new password."
            : "Choose a new password."}
      </p>

      {(mode === "signin" || mode === "signup") && (
        <div className="mt-6 space-y-3">
          {inTelegram && (
            <button
              type="button"
              disabled={busy}
              className={primary}
              onClick={() =>
                void run(async () => {
                  if (!(await signInWithTelegram(true)))
                    throw new Error("Couldn't sign in with Telegram");
                })
              }
            >
              <span className="inline-flex items-center gap-2">
                <Send className="h-4 w-4" /> Continue with Telegram
              </span>
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            className="inline-flex h-12 w-full items-center justify-center gap-2.5 rounded-2xl border border-[#747775] bg-white px-3 text-sm font-medium leading-5 text-[#1F1F1F] transition-all active:scale-[0.98] disabled:opacity-60 dark:border-[#8E918F] dark:bg-[#131314] dark:text-[#E3E3E3]"
            onClick={() => void run(() => signInWithGoogle())}
          >
            <GoogleMark /> Continue with Google
          </button>
          {inTelegram && (
            <p className="text-xs text-muted-foreground">
              Google opens in your phone's browser. Sign in there, then tap Connect Telegram on your
              account page to use the same account here.
            </p>
          )}
          <div className="flex items-center gap-3 py-1 text-xs text-muted-foreground">
            <span className="h-px flex-1 bg-border" /> or with email{" "}
            <span className="h-px flex-1 bg-border" />
          </div>
        </div>
      )}

      <form onSubmit={onSubmit} className="space-y-4">
        {mode === "signup" && (
          <div className="space-y-1.5">
            <Label htmlFor="name" className={label}>
              Name
            </Label>
            <Input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="name"
              className={field}
            />
          </div>
        )}
        {mode !== "reset" && (
          <div className="space-y-1.5">
            <Label htmlFor="email" className={label}>
              Email
            </Label>
            <Input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              className={field}
            />
          </div>
        )}
        {mode !== "forgot" && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="password" className={label}>
                {mode === "reset" ? "New password" : "Password"}
              </Label>
              {mode === "signin" && (
                <button
                  type="button"
                  onClick={() => setMode("forgot")}
                  className="text-xs font-semibold text-primary/80 hover:text-primary"
                >
                  Forgot password?
                </button>
              )}
            </div>
            <Input
              id="password"
              type="password"
              required
              minLength={mode === "signin" ? 6 : 8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              className={field}
            />
          </div>
        )}
        <button type="submit" disabled={busy} className={primary}>
          {mode === "signin"
            ? "Sign in"
            : mode === "signup"
              ? "Create account"
              : mode === "forgot"
                ? "Send reset link"
                : "Save password"}
        </button>
      </form>

      <p className="mt-5 text-center text-sm text-muted-foreground">
        {mode === "signin" ? (
          <>
            New here?{" "}
            <button
              type="button"
              className="font-semibold text-primary"
              onClick={() => setMode("signup")}
            >
              Create an account
            </button>
          </>
        ) : (
          <button
            type="button"
            className="font-semibold text-primary"
            onClick={() => setMode("signin")}
          >
            Back to sign in
          </button>
        )}
      </p>
    </div>
  );
}

function SignedIn() {
  const qc = useQueryClient();
  const tg = telegramWebApp();
  const account = useQuery({ queryKey: ["account"], queryFn: () => getAccount() });
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    try {
      await fn();
      await qc.invalidateQueries({ queryKey: ["account"] });
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusy(false);
    }
  }

  if (account.isLoading) {
    return (
      <div className="mx-auto h-8 w-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
    );
  }
  if (account.error || !account.data) {
    return (
      <div>
        <p className="text-sm text-destructive">{errText(account.error)}</p>
        <button
          type="button"
          className={`${secondary} mt-4`}
          onClick={() => void supabase.auth.signOut()}
        >
          Sign out
        </button>
      </div>
    );
  }
  const a = account.data;

  return (
    <div>
      <h1 className="text-2xl font-extrabold tracking-tight">
        {a.name ? `Hi, ${a.name}` : "Your account"}
      </h1>
      <p className="mt-1.5 text-sm text-muted-foreground">
        {a.telegram_only ? "Signed in with Telegram" : a.email}
      </p>

      <section className="mt-6 rounded-2xl border border-border/40 bg-white/50 dark:bg-black/20 p-4">
        <h2 className="text-sm font-bold">Telegram</h2>
        {a.telegram ? (
          <>
            <p className="mt-1 text-sm text-muted-foreground">
              Connected{a.telegram.username ? ` as @${a.telegram.username}` : ""}. Opening FlashGyan
              in Telegram signs you in.
            </p>
            {!a.telegram_only && (
              <button
                type="button"
                disabled={busy}
                className={`${secondary} mt-3`}
                onClick={() => void run(async () => void (await unlinkTelegram()))}
              >
                Disconnect Telegram
              </button>
            )}
          </>
        ) : (
          <>
            <p className="mt-1 text-sm text-muted-foreground">
              Connect Telegram to use this account in the FlashGyan bot's app without signing in.
            </p>
            <button
              type="button"
              disabled={busy}
              className={`${primary} mt-3`}
              onClick={() =>
                void run(async () => {
                  if (tg?.initData) {
                    toast.success(
                      linkResultText(await linkTelegramHere({ data: { initData: tg.initData } })),
                    );
                    return;
                  }
                  const { url } = await createTelegramLink();
                  window.open(url, "_blank", "noopener");
                  toast.info("Tap Start in Telegram to finish connecting.");
                })
              }
            >
              {tg ? "Connect this Telegram" : "Connect Telegram"}
            </button>
          </>
        )}
      </section>

      {a.telegram_only && (
        <section className="mt-3 rounded-2xl border border-border/40 bg-white/50 dark:bg-black/20 p-4">
          <h2 className="text-sm font-bold">Use it on the website too</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            On the website, sign in with Google or email, open your account page and tap Connect
            Telegram. Everything from this Telegram account moves across.
          </p>
        </section>
      )}

      <button
        type="button"
        className={`${secondary} mt-6`}
        onClick={() =>
          void supabase.auth.signOut().then(() => qc.removeQueries({ queryKey: ["account"] }))
        }
      >
        Sign out
      </button>
      {tg && a.telegram && (
        <p className="mt-2 text-center text-xs text-muted-foreground">
          In Telegram you'll be signed in again next time you open the app.
        </p>
      )}
      <DeleteAccountCard />
    </div>
  );
}

function GoogleMark() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      className="h-[18px] w-[18px]"
      aria-hidden="true"
    >
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}
