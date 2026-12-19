import { createFileRoute } from "@tanstack/react-router";

// The knowledge bridge for RAS Bandhu's server (signed with KB_BRIDGE_SECRET; see kb-bridge.ts).
export const Route = createFileRoute("/api/kb/search")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { handleKbSearch } = await import("@/lib/kb-bridge.server");
        return handleKbSearch(request);
      },
    },
  },
});
