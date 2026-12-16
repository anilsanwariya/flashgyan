import { createFileRoute } from "@tanstack/react-router";

// AI pre-check of an answer copy for checking staff; streams PrecheckEvent lines.
export const Route = createFileRoute("/api/aw/precheck")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { handleAwPrecheck } = await import("@/lib/aw-precheck.server");
        return handleAwPrecheck(request);
      },
    },
  },
});
