import { createFileRoute } from "@tanstack/react-router";

// RAS Bandhu's import of the Mains material (signed with KB_BRIDGE_SECRET; see kb-bridge.ts).
export const Route = createFileRoute("/api/kb/mains")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { handleKbMains } = await import("@/lib/kb-bridge.server");
        return handleKbMains(request);
      },
    },
  },
});
