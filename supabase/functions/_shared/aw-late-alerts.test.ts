import {
  MAX_LINES,
  cleanLateSettings,
  hoursWaiting,
  lateAlertText,
  stageFor,
  type LateItem,
} from "../../../src/lib/aw-late-alerts.ts";

function equal(actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) throw new Error(`Expected ${b}, got ${a}`);
}

const NOW = new Date("2026-12-17T12:00:00Z");
const ago = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString();

Deno.test("settings are kept in range", () => {
  equal(cleanLateSettings(null), { enabled: true, warn_hours: 36 });
  equal(cleanLateSettings({ enabled: false, warn_hours: 2 }), { enabled: false, warn_hours: 6 });
  equal(cleanLateSettings({ warn_hours: 60 }), { enabled: true, warn_hours: 47 });
  equal(cleanLateSettings({ warn_hours: "x" }), { enabled: true, warn_hours: 36 });
});

Deno.test("the alert a copy is due", () => {
  equal(stageFor(ago(35.9), 36, NOW), null);
  equal(stageFor(ago(36), 36, NOW), "warn");
  equal(stageFor(ago(47.9), 36, NOW), "warn");
  equal(stageFor(ago(48), 36, NOW), "late");
  equal(stageFor(null, 36, NOW), null);
  equal(stageFor("not a date", 36, NOW), null);
  equal(hoursWaiting(ago(50.7), NOW), 50);
});

const item = (over: Partial<LateItem>): LateItem => ({
  code: "AW-000101",
  kind: "daily",
  stage: "warn",
  hours: 37,
  where: "queue",
  evaluator: null,
  ...over,
});

Deno.test("mentors' message lists late copies first", () => {
  equal(
    lateAlertText([
      item({}),
      item({
        code: "AW-000102",
        kind: "test",
        stage: "late",
        hours: 50,
        where: "checking",
        evaluator: "Asha",
      }),
      item({ code: "AW-000103", kind: "paper", hours: 40, where: "review" }),
    ]),
    [
      "⏰ 3 copies need checking soon:",
      "",
      "🔴 AW-000102 (test) · 50h · being checked by Asha",
      "🟠 AW-000103 (full paper) · 40h · waiting for a mentor's approval",
      "🟠 AW-000101 (daily) · 37h · nobody has taken it",
    ].join("\n"),
  );
});

Deno.test("all late, or the evaluator's own", () => {
  equal(
    lateAlertText([item({ stage: "late", hours: 49, where: "checking", evaluator: "Asha" })], true),
    "🚨 A copy is past 48 hours and not back with its student:\n\n🔴 AW-000101 (daily) · 49h · you're checking it",
  );
});

Deno.test("long lists are cut short", () => {
  const many = Array.from({ length: MAX_LINES + 3 }, (_, i) => item({ code: `AW-${i}` }));
  const lines = lateAlertText(many).split("\n");
  equal(lines.length, 2 + MAX_LINES + 1);
  equal(lines.at(-1), "…and 3 more");
});
