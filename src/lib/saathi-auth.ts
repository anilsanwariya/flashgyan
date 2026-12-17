// Browser-side access for SAATHI's metered AI actions. Website students use
// their existing account; inside Telegram, the first action creates or reuses
// the account linked to the signed Telegram user.
import { supabase } from "@/integrations/supabase/client";
import { signInWithTelegram, telegramWebApp } from "@/hooks/use-student";

export async function saathiAccessToken(): Promise<string> {
  let session = (await supabase.auth.getSession()).data.session;
  if (!session?.access_token && telegramWebApp()) {
    await signInWithTelegram(true);
    session = (await supabase.auth.getSession()).data.session;
  }
  const token = session?.access_token;
  if (!token) throw new Error("Sign in to use SAATHI.");
  return token;
}
