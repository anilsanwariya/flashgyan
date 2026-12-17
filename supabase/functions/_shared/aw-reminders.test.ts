import {
  cleanSettings,
  eveningText,
  inWindow,
  istWhen,
  morningText,
  parseTime,
  planEndText,
  planEndingSoon,
  testDueSoon,
  testText,
} from "../../../src/lib/aw-reminders.ts";
import { remindersCommand, remindersReply } from "./aw-bot-link.ts";

function equal(actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) !== JSON.stringify(expected))
    throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

// 07:30 India time on 17 December is 02:00 UTC.
const ist = (hhmm: string, day = "2026-12-17") => new Date(`${day}T${hhmm}:00+05:30`);

Deno.test("reminder windows run from the set time, India time, the same day", () => {
  equal(parseTime("07:00"), 420);
  equal(parseTime("7:00"), null);
  equal(parseTime("24:00"), null);
  equal(inWindow(ist("06:59"), "07:00", 4), false);
  equal(inWindow(ist("07:00"), "07:00", 4), true);
  equal(inWindow(ist("10:59"), "07:00", 4), true);
  equal(inWindow(ist("11:00"), "07:00", 4), false);
  // A late evening window stops at midnight.
  equal(inWindow(ist("23:59"), "22:30", 3), true);
  equal(inWindow(ist("00:10", "2026-12-18"), "22:30", 3), false);
});

Deno.test("settings keep the defaults for anything not valid", () => {
  equal(cleanSettings(null), { enabled: true, morning: "07:00", evening: "19:30" });
  equal(cleanSettings({ enabled: false, morning: "06:15", evening: "9pm" }), {
    enabled: false,
    morning: "06:15",
    evening: "19:30",
  });
});

Deno.test("tests close soon only while open and within six hours", () => {
  const now = ist("12:00");
  const t = (opens: string, due: string) => ({
    opens_at: ist(opens).toISOString(),
    due_at: ist(due).toISOString(),
  });
  equal(testDueSoon(t("09:00", "17:00"), now), true);
  equal(testDueSoon(t("09:00", "18:30"), now), false);
  equal(testDueSoon(t("13:00", "17:00"), now), false);
  equal(testDueSoon(t("09:00", "11:59"), now), false);
});

Deno.test("plans end soon within three days", () => {
  const now = ist("12:00");
  equal(planEndingSoon(ist("12:00", "2026-12-20").toISOString(), now), true);
  equal(planEndingSoon(ist("12:01", "2026-12-20").toISOString(), now), false);
  equal(planEndingSoon(ist("11:00").toISOString(), now), false);
  equal(planEndingSoon(null, now), false);
});

Deno.test("messages say what's due, in India time, with how to stop them", () => {
  equal(istWhen(ist("17:00", "2026-12-18").toISOString()), "5:00 pm, Fri 18 Dec");
  equal(istWhen(ist("00:05", "2026-12-18").toISOString()), "12:05 am, Fri 18 Dec");
  const m = morningText({ answers: 2, questions: ["Q one", "Q two", "Q three", "Q four"] });
  equal(m.startsWith("☀️ Good morning! You can send 2 answers today."), true);
  equal(m.includes("3. Q three\n…and 1 more on the website."), true);
  equal(m.endsWith("Turn these off: /reminders"), true);
  equal(morningText({ answers: 1, questions: [] }).includes("1 answer today"), true);
  equal(eveningText({ left: 1 }).includes("1 answer left until midnight"), true);
  equal(
    testText({
      title: "Test 4",
      series: "RAS Mains 2026",
      due_at: ist("17:00").toISOString(),
    }).split("\n")[0],
    "⏰ RAS Mains 2026: “Test 4” closes at 5:00 pm, Thu 17 Dec.",
  );
  equal(
    planEndText({ plan: "Gold", ends_at: ist("23:59").toISOString(), paper: 2, calls: 0 }).includes(
      "You still have 2 full answer sheet checks.",
    ),
    true,
  );
  equal(
    planEndText({ plan: "Gold", ends_at: ist("23:59").toISOString(), paper: 1, calls: 1 }).includes(
      "1 full answer sheet check and 1 mentorship call",
    ),
    true,
  );
});

Deno.test("/reminders reads on, off or the current choice", () => {
  equal(remindersCommand("/reminders"), null);
  equal(remindersCommand("/reminders@FlashGyanBot off"), false);
  equal(remindersCommand("/REMINDERS On"), true);
  equal(remindersCommand("/reminders maybe"), null);
  equal(remindersCommand("/remind"), undefined);
  equal(remindersCommand("/reminders on now"), undefined);
  equal(remindersReply({ linked: false }, false).startsWith("Reminders are for students"), true);
  equal(
    remindersReply({ linked: true, ready: true, on: false }, true).startsWith(
      "🔕 Reminders are off.",
    ),
    true,
  );
  equal(
    remindersReply({ linked: true, ready: true, on: true }, true).endsWith("/reminders off"),
    true,
  );
});
