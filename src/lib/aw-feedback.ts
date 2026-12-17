// Ready-made feedback: which comments suit a copy, in what order, and how one
// is added to the feedback being written. Shared by the server, the checking
// page and the Deno tests (no imports).

export type Snippet = {
  id: string;
  // null: the team's, kept by the admin and mentors.
  owner_id: string | null;
  body: string;
  // null: any paper / any subject of the paper.
  paper: string | null;
  subject: string | null;
  position: number;
};

export const MAX_SNIPPET = 600;
// How many each list may hold.
export const MAX_TEAM = 300;
export const MAX_OWN = 100;

// Comments that fit a copy: the copy's subject first, then its paper, then
// general ones; at each level the checker's own before the team's. A comment
// for another paper or subject is left out. A copy with no paper ("whole
// paper", or from before papers) gets only general comments and those for
// its paper, if it has one.
export function snippetsFor(
  list: Snippet[],
  copy: { paper: string | null; subject: string | null },
): Snippet[] {
  const level = (s: Snippet) => {
    if (s.subject) return s.paper === copy.paper && s.subject === copy.subject ? 0 : -1;
    if (s.paper) return s.paper === copy.paper ? 1 : -1;
    return 2;
  };
  return list
    .map((s) => ({ s, l: level(s) }))
    .filter((x) => x.l >= 0)
    .sort(
      (a, b) =>
        a.l - b.l ||
        Number(a.s.owner_id === null) - Number(b.s.owner_id === null) ||
        a.s.position - b.s.position ||
        a.s.body.localeCompare(b.s.body),
    )
    .map((x) => x.s);
}

// Adds a comment to the feedback: on a new line, not twice in a row, within
// the feedback's length.
export function addSnippet(current: string, body: string, max = 5000): string {
  const text = body.trim();
  if (!text) return current;
  const base = current.replace(/\s+$/, "");
  if (base.endsWith(text)) return current;
  const next = base ? `${base}\n${text}` : text;
  return next.slice(0, max);
}

// A short label for a chip: the first line, cut at a word.
export function snippetLabel(body: string, max = 48): string {
  const line = body.trim().split(/\r?\n/)[0];
  if (line.length <= max) return line;
  const cut = line.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return `${(space > max / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

// Where a comment shows, for the editor.
export function snippetScope(s: { paper: string | null; subject: string | null }): string {
  if (s.subject) return `${s.paper} · ${s.subject}`;
  return s.paper ?? "Any paper";
}
