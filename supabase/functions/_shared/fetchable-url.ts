// Whether a link pasted by an admin (or a redirect it leads to) may be fetched by the
// server: used by the news collector's readPage (src/lib/ca-collect.server.ts). Plain
// TypeScript, so the Deno tests in this folder cover it.

// A link that may be fetched: http(s) to a public host name, not this machine, a private
// network or a cloud metadata address (an admin pastes these, and a page can redirect).
export function fetchableUrl(raw: string): URL | null {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  if (u.username || u.password) return null;
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host || host === "localhost" || /\.(localhost|local|internal|lan|home)$/.test(host))
    return null;
  if (/^[\d.]+$/.test(host)) {
    const p = host.split(".").map(Number);
    if (p.length !== 4 || p.some((n) => !Number.isInteger(n) || n > 255)) return null;
    const [a, b] = p;
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      a >= 224
    )
      return null;
  } else if (host.includes(":")) {
    // IPv6 literals: only global ones.
    if (host === "::" || host === "::1" || /^(fc|fd|fe8|fe9|fea|feb|::ffff:)/.test(host))
      return null;
  }
  return u;
}
