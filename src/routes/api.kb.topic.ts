import { createFileRoute } from "@tanstack/react-router";

// The knowledge bridge for RAS Bandhu's server (signed with KB_BRIDGE_SECRET; see kb-bridge.ts).
export const Route = createFileRoute("/api/kb/topic")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { handleKbTopic } = await import("@/lib/kb-bridge.server");
        return handleKbTopic(request);
      },
    },
  },
});
