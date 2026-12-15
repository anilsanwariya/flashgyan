import { createFileRoute } from "@tanstack/react-router";

// AI audit of a checked copy for mentors; streams AuditEvent lines.
export const Route = createFileRoute("/api/aw/audit")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { handleAwAudit } = await import("@/lib/aw-audit.server");
        return handleAwAudit(request);
      },
    },
  },
});
