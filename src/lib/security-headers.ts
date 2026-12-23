// Security headers on every response the website sends (docs/SECURITY.md, "Headers",
// ADR-060). Added in src/server.ts. Framing is allowed only where the app is meant to be
// shown inside another page: Telegram's web clients (the mini app) and Lovable's editor
// preview.

// Pages that may show the app in a frame.
export const FRAME_ANCESTORS = [
  "'self'",
  "https://web.telegram.org",
  "https://*.telegram.org",
  "https://lovable.dev",
  "https://*.lovable.dev",
  "https://*.lovable.app",
] as const;

// Enforced: only rules that can't break the app's own scripts, styles, previews or
// checkout.
export const CONTENT_SECURITY_POLICY = [
  `frame-ancestors ${FRAME_ANCESTORS.join(" ")}`,
  "object-src 'none'",
  "base-uri 'self'",
].join("; ");

export const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy":
    // geolocation: the atlas map's "near me".
    'camera=(), microphone=(), geolocation=(self), payment=(self "https://checkout.razorpay.com" "https://api.razorpay.com"), usb=()',
  // Without includeSubDomains, so a subdomain that isn't on HTTPS yet keeps working.
  "Strict-Transport-Security": "max-age=31536000",
  "Content-Security-Policy": CONTENT_SECURITY_POLICY,
};

// The response with the security headers; a header the route set itself is kept.
export function withSecurityHeaders(response: Response): Response {
  // A response from fetch() has fixed headers, so the body and status are carried over.
  const out = new Response(response.body, response);
  for (const [name, value] of Object.entries(SECURITY_HEADERS))
    if (!out.headers.has(name)) out.headers.set(name, value);
  return out;
}
