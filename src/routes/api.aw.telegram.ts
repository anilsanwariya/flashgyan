import { createFileRoute } from "@tanstack/react-router";

// Answer copies sent through the Telegram bot: the bot's signed calls only.
export const Route = createFileRoute("/api/aw/telegram")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { handleAwTelegram } = await import("@/lib/aw-telegram.server");
        return handleAwTelegram(request);
      },
    },
  },
});
