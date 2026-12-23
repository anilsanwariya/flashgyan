import { assert, assertEquals } from "jsr:@std/assert@1";
import { fetchableUrl } from "./fetchable-url.ts";

Deno.test("public http and https links may be fetched", () => {
  assertEquals(fetchableUrl("https://example.com/a.pdf")?.hostname, "example.com");
  assertEquals(fetchableUrl("http://rajasthan.gov.in/news")?.hostname, "rajasthan.gov.in");
  assertEquals(fetchableUrl("https://8.8.8.8/")?.hostname, "8.8.8.8");
});

Deno.test("other schemes, credentials and bad links are refused", () => {
  for (const url of [
    "file:///etc/passwd",
    "ftp://example.com/x",
    "javascript:alert(1)",
    "https://user:pass@example.com/",
    "not a url",
  ])
    assertEquals(fetchableUrl(url), null, url);
});

Deno.test("this machine, private networks and metadata addresses are refused", () => {
  for (const url of [
    "http://localhost:3000/",
    "http://api.localhost/",
    "http://printer.local/",
    "http://127.0.0.1/",
    "http://2130706433/", // 127.0.0.1 written as a number
    "http://0x7f.1/",
    "http://10.1.2.3/",
    "http://172.16.0.1/",
    "http://172.31.255.255/",
    "http://192.168.1.1/",
    "http://169.254.169.254/latest/meta-data/",
    "http://100.64.0.1/",
    "http://0.0.0.0/",
    "http://[::1]/",
    "http://[fd00::1]/",
    "http://[fe80::1]/",
    "http://[::ffff:127.0.0.1]/",
  ])
    assertEquals(fetchableUrl(url), null, url);
  // Just outside the private ranges.
  assert(fetchableUrl("http://172.32.0.1/"));
  assert(fetchableUrl("http://11.0.0.1/"));
});
