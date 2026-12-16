import {
  canSend,
  isoToIstInput,
  istInputToIso,
  resultsOut,
  standing,
  testPhase,
} from "../../../src/lib/aw-series.ts";

function equal(actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) !== JSON.stringify(expected))
    throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

const test = { opens_at: "2026-12-20T04:30:00.000Z", due_at: "2026-12-22T18:30:00.000Z" };
const at = (iso: string) => new Date(iso);

Deno.test("a test is upcoming, open, then closed", () => {
  equal(testPhase(test, at("2026-12-20T04:29:59Z")), "upcoming");
  equal(testPhase(test, at("2026-12-20T04:30:00Z")), "open");
  equal(testPhase(test, at("2026-12-22T18:30:00Z")), "open");
  equal(testPhase(test, at("2026-12-22T18:30:01Z")), "closed");
});

Deno.test("an answer started before the deadline has 30 minutes' grace", () => {
  const started = "2026-12-22T18:20:00Z";
  equal(canSend(test, null, at("2026-12-21T00:00:00Z")), true);
  equal(canSend(test, started, at("2026-12-22T18:45:00Z")), true);
  equal(canSend(test, started, at("2026-12-22T19:01:00Z")), false);
  equal(canSend(test, "2026-12-22T18:31:00Z", at("2026-12-22T18:40:00Z")), false);
  equal(canSend(test, null, at("2026-12-22T18:40:00Z")), false);
  equal(canSend(test, started, at("2026-12-19T00:00:00Z")), false);
});

Deno.test("results come out after the grace", () => {
  equal(resultsOut(test, at("2026-12-22T18:59:00Z")), false);
  equal(resultsOut(test, at("2026-12-22T19:01:00Z")), true);
});

Deno.test("standing shares ranks on ties and counts those behind", () => {
  const all = [120, 95, 95, 80, 60];
  equal(standing(all, 120), { rank: 1, of: 5, ahead_of: 100 });
  equal(standing(all, 95), { rank: 2, of: 5, ahead_of: 50 });
  equal(standing(all, 60), { rank: 5, of: 5, ahead_of: 0 });
  equal(standing([70], 70), { rank: 1, of: 1, ahead_of: null });
});

Deno.test("datetimes round-trip on India time", () => {
  equal(istInputToIso("2026-12-20T10:00"), "2026-12-20T04:30:00.000Z");
  equal(isoToIstInput("2026-12-20T04:30:00.000Z"), "2026-12-20T10:00");
  equal(istInputToIso("20/12/2026"), null);
});
