import {
  DEFAULT_HANDOVER,
  botUrl,
  isMovedCommand,
  movedButton,
  movedText,
  movedUrl,
  parseHandover,
} from "./ras-handover.ts";

function equal(actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) !== JSON.stringify(expected))
    throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

const ON = { on: true, site: "https://rasbandhu.com", bot: "RasBandhuBot" };

Deno.test("the switch is off when missing, malformed or without a valid site", () => {
  equal(parseHandover(null), DEFAULT_HANDOVER);
  equal(parseHandover("on"), DEFAULT_HANDOVER);
  equal(parseHandover({ on: "true", site: ON.site }).on, false);
  equal(parseHandover({ on: true, site: "http://rasbandhu.com" }).on, false);
  equal(parseHandover({ on: true, site: "javascript:alert(1)" }).on, false);
  equal(parseHandover({ on: true, site: "https://rasbandhu.com/evil?x=" }).on, false);
});

Deno.test("a valid switch is read, trimming slashes and the @", () => {
  equal(parseHandover({ on: true, site: " https://rasbandhu.com/ ", bot: "@RasBandhuBot" }), ON);
  equal(parseHandover({ on: true, site: ON.site, bot: "bad name!" }).bot, "");
});

Deno.test("moved pages keep their path and query", () => {
  equal(movedUrl(ON, "/saathi", "?q=1"), "https://rasbandhu.com/saathi?q=1");
  equal(movedUrl(ON, "/account", "next=%2Fanswer-writing"), "https://rasbandhu.com/account?next=%2Fanswer-writing");
  equal(movedUrl(ON, "/checking"), "https://rasbandhu.com/checking");
});

Deno.test("the bot points to the RAS Bandhu bot, or its site with no bot set", () => {
  equal(botUrl(ON), "https://t.me/RasBandhuBot");
  equal(botUrl({ ...ON, bot: "" }), "https://rasbandhu.com");
  equal(movedButton(ON), { text: "Open RAS Bandhu bot", url: "https://t.me/RasBandhuBot" });
  if (!movedText(ON).includes("@RasBandhuBot")) throw new Error("names the bot");
  if (!movedText({ ...ON, bot: "" }).includes("rasbandhu.com")) throw new Error("names the site");
});

Deno.test("only answer writing, checking and SAATHI commands are moved", () => {
  for (const c of ["ask", "answer", "check", "copy", "reminders", "ASK"]) equal(isMovedCommand(c), true);
  for (const c of ["start", "flashcards", "mcq", "daily", "help", null]) equal(isMovedCommand(c), false);
  equal(isMovedCommand("quiz", "ask"), true);
  equal(isMovedCommand("study", "flashcards"), false);
});
