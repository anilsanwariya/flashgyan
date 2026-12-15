import {
  callTimeProblem,
  indianMobile,
  isOpenCall,
  meetingLinkOk,
} from "../../../src/lib/aw-calls.ts";

function equal(actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) !== JSON.stringify(expected))
    throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

Deno.test("a call is set at least half an hour and at most 60 days ahead", () => {
  const now = new Date("2026-12-15T12:00:00Z");
  equal(callTimeProblem("2026-12-15T12:20:00Z", now), "Set the call at least 30 minutes from now.");
  equal(callTimeProblem("2026-12-16T12:00:00Z", now), null);
  equal(callTimeProblem("2027-03-01T12:00:00Z", now), "Set the call within 60 days.");
  equal(callTimeProblem("soon", now), "Pick a date and time.");
});

Deno.test("meeting links must be https", () => {
  equal(meetingLinkOk("https://meet.google.com/abc-defg-hij"), true);
  equal(meetingLinkOk("http://zoom.us/j/1"), false);
  equal(meetingLinkOk("javascript:alert(1)"), false);
  equal(meetingLinkOk("meet"), false);
});

Deno.test("Indian mobile numbers in common spellings", () => {
  equal(indianMobile("98290 12345"), "+919829012345");
  equal(indianMobile("+91-98290-12345"), "+919829012345");
  equal(indianMobile("09829012345"), "+919829012345");
  equal(indianMobile("12345"), null);
  equal(indianMobile("5829012345"), null);
});

Deno.test("calls asked for or scheduled are open", () => {
  equal(isOpenCall("requested"), true);
  equal(isOpenCall("scheduled"), true);
  equal(isOpenCall("done"), false);
});
