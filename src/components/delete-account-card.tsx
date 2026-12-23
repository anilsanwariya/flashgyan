// "Delete my account" on the account page: the student types DELETE to confirm.
// Purchases and invoices are kept (tax); everything else of theirs is deleted (ADR-059).
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { deleteAccount } from "@/lib/accounts.functions";

const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");

export function DeleteAccountCard() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const ready = typed.trim() === "DELETE";

  async function remove() {
    if (!ready || busy) return;
    setBusy(true);
    try {
      await deleteAccount({ data: { confirm: "DELETE" } });
      // The account no longer exists, so only this browser's session is cleared.
      await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
      qc.clear();
      setOpen(false);
      toast.success("Your account has been deleted.");
      void navigate({ to: "/" });
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(o) => {
        if (busy) return;
        setOpen(o);
        if (!o) setTyped("");
      }}
    >
      <AlertDialogTrigger asChild>
        <button
          type="button"
          className="mt-3 w-full h-11 rounded-2xl text-sm font-semibold text-destructive inline-flex items-center justify-center gap-2"
        >
          <Trash2 className="h-4 w-4" />
          Delete my account
        </button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete your account?</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2">
              <p>
                This deletes your answer copies and checked copies, credits, calls, chats, reminders
                and Telegram connection, with the bot's memory of your Telegram. It can't be undone,
                and any plan time left is lost.
              </p>
              <p>Your purchase records and invoices are kept, as tax law requires.</p>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            void remove();
          }}
        >
          <Label htmlFor="delete-confirm">Type DELETE to confirm</Label>
          <Input
            id="delete-confirm"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            autoCapitalize="characters"
          />
          <AlertDialogFooter className="pt-2">
            <AlertDialogCancel type="button" disabled={busy}>
              Keep my account
            </AlertDialogCancel>
            <Button type="submit" variant="destructive" disabled={!ready || busy}>
              {busy ? "Deleting…" : "Delete for good"}
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
