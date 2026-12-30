// npm run check — asserts on the industry-ai event config, Meet links and the calendar invite.
// Optional: node scripts/check.js out-dir → also writes the confirmation + reminder emails as .html
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { loadContent } = require("../lib/load-content");
const { buildConfirmationEmail, meetInfo, buildIcs } = require("../lib/emails");

process.env.MEET_URL = "https://meet.google.com/old-link-old"; // the 15.12 link must never be used
delete process.env.MEET_URL_MEP;
const c = loadContent("industry");
const meet = meetInfo(c);
assert.strictEqual(meet.url, "https://meet.google.com/xva-uoqb-sny");
assert.notStrictEqual(c.eventKey, "industry", "the 15.12 registrants must not get this conference's reminders");
assert.ok(c.meet.url.startsWith("https://meet.google.com/"), "content-industry.js meet.url");

// 10:00–13:00 Israel (UTC+2 in January)
assert.strictEqual(meet.startUtc, "20270119T080000Z");
assert.strictEqual(meet.endUtc, "20270119T110000Z");
assert.ok(meet.calendarUrl.includes("dates=20270119T080000Z/20270119T110000Z"));

// Dates and weekdays as on the page
const weekday = (iso) => new Date(iso + "T12:00:00Z").toLocaleDateString("he-IL", { weekday: "long", timeZone: "UTC" });
assert.strictEqual(weekday("2027-01-19"), "יום שלישי");
assert.ok(c.details.find((d) => d.key === "date").value.startsWith("יום שלישי, 19.1.2027"));
assert.strictEqual(c.reminders.map((r) => r.date).join(), "2027-01-17,2027-01-18,2027-01-19");

// Invite: CRLF lines, none longer than 75 bytes, attendee + organizer present
const data = { name: "ישראל ישראלי", email: "test@example.com" };
const ics = buildIcs(data, c, meet);
ics.split("\r\n").forEach((l) => assert.ok(Buffer.byteLength(l) <= 75, `long ics line: ${l}`));
assert.ok(ics.includes("ORGANIZER;CN=Pro Algorithm:mailto:office@pro-algo.com"));
assert.ok(ics.includes("mailto:test@example.com"));

// No .ics invite (spam); every email has the Meet button and the add-to-calendar link
const conf = buildConfirmationEmail(data, c);
assert.ok(!conf.icalEvent && conf.html.includes(meet.url) && conf.html.includes("calendar.google.com"));
const rem = buildConfirmationEmail(data, c, c.reminders[2], { invite: false });
assert.ok(!rem.icalEvent && rem.html.includes(meet.url) && rem.subject.includes("היום"));

// Without a Meet link the emails still build (no Meet block)
delete process.env.MEET_URL;
c.meet.url = "";
assert.strictEqual(meetInfo(c), null);
assert.ok(!buildConfirmationEmail(data, c).icalEvent);


// 29.12 SOLIDWORKS conference: its own key, Meet env var and reminder dates, apart from the main conference
process.env.MEET_URL_MEP = "https://meet.google.com/aaa-bbbb-ccc";
process.env.MEET_URL_SOLIDWORKS = "https://meet.google.com/sss-wwww-zzz";
const sw = loadContent("solidworks");
assert.strictEqual(sw.eventKey, "solidworks");
assert.strictEqual(weekday("2026-12-29"), "יום שלישי");
assert.ok(sw.details.find((d) => d.key === "date").value.startsWith("יום שלישי, 29.12.2026"));
const swMeet = meetInfo(sw);
assert.strictEqual(swMeet.url, "https://meet.google.com/sss-wwww-zzz");
assert.strictEqual(swMeet.startUtc, "20261229T080000Z");
assert.strictEqual(meetInfo(loadContent("industry")).url, "https://meet.google.com/aaa-bbbb-ccc");
assert.strictEqual(sw.reminders.map((r) => r.date).join(), "2026-12-27,2026-12-28,2026-12-29");
assert.ok(!sw.reminders.some((r) => c.reminders.some((x) => x.date === r.date)), "reminder dates overlap");
assert.ok(buildConfirmationEmail(data, sw).subject.includes("29.12"));
delete process.env.MEET_URL_SOLIDWORKS;
assert.strictEqual(meetInfo(sw), null, "without its own link the 29.12 emails must not carry the main conference link");
delete process.env.MEET_URL_MEP;
delete process.env.MEET_URL;

const out = process.argv[2];
if (out) {
  fs.mkdirSync(out, { recursive: true });
  const logo = path.join(__dirname, "..", "public", "assets", "images", "MAIN-LOGO.png");
  const html = (m) => m.html.replace(/cid:[\w-]+/, "file:///" + logo.replace(/\\/g, "/"));
  fs.writeFileSync(path.join(out, "confirmation.html"), html(conf));
  c.reminders.forEach((r, i) => {
    process.env.MEET_URL_MEP = "https://meet.google.com/abc-defg-hij";
    fs.writeFileSync(path.join(out, `reminder${i + 1}.html`), html(buildConfirmationEmail(data, c, r, { invite: false })));
  });
  fs.writeFileSync(path.join(out, "invite.ics"), ics);
  console.log("emails written to", out);
}
console.log("check ok");
