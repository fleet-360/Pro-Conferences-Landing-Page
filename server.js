// Serves the landing page and emails RSVP submissions.
//
//   npm start            → http://localhost:5510
//
// SMTP settings come from .env (see .env.example). Without SMTP_HOST the server runs in
// dry-run mode: emails are printed to the console instead of being sent.
// On Vercel, files in public/ are served directly by Vercel; this server only handles /api/*.
// Each RSVP submission:
//   0. saves it on the main site (lib/registrants.js, CONF_API_URL in .env), which also tells the CRM;
//      the admin sees the list at www.pro-algo.com/contracts/conferences
//   1. emails the details to public/js/content.js → rsvp.notify.recipients
//   2. emails a confirmation to the attendee (events with a Meet link: everyone; otherwise only if attending)
//   3. POSTs the data to the Make scenario at MAKE_WEBHOOK_URL (.env)
// GET /api/reminders (Vercel cron, 08:00 Israel time) sends that day's reminder — see handleReminders.

const fs = require("fs");
const http = require("http");
const path = require("path");
const nodemailer = require("nodemailer");
const { loadContent } = require("./lib/load-content");
const { buildRsvpEmail, buildConfirmationEmail } = require("./lib/emails");
const { addRegistrant, mark, listRegistrants } = require("./lib/registrants");

const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, "public");
const ENV_PATH = path.join(ROOT, ".env");
if (fs.existsSync(ENV_PATH)) process.loadEnvFile(ENV_PATH);

const PORT = Number(process.env.PORT) || 5510;
const MAX_BODY_BYTES = 10 * 1024;

/* ---------- Mail transport ---------- */

const DRY_RUN = !process.env.SMTP_HOST;

const transporter = DRY_RUN
  ? nodemailer.createTransport({ jsonTransport: true })
  : nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      secure: process.env.SMTP_SECURE === "true",
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined
    });

const FROM = () => process.env.MAIL_FROM || process.env.SMTP_USER || "rsvp@localhost";

async function sendMail(message) {
  const info = await transporter.sendMail({ from: FROM(), ...message });
  if (DRY_RUN) {
    console.log(`[dry-run] email not sent (no SMTP_HOST). Would send:\n  to: ${message.to}\n  subject: ${message.subject}\n  ${message.text.replace(/\n/g, "\n  ")}`);
  } else {
    console.log(`[mail] sent "${message.subject}" to ${message.to} (${info.messageId})`);
  }
}

// 1) Internal notification to rsvp.notify.recipients — every submission
async function sendNotification(data, content) {
  const recipients = (content.rsvp.notify && content.rsvp.notify.recipients) || [];
  if (!recipients.length) throw new Error("rsvp.notify.recipients in public/js/content.js is empty");
  await sendMail({ to: recipients.join(", "), ...buildRsvpEmail(data, content) });
}

// 2) Confirmation to the attendee — only when they confirmed attendance
async function sendConfirmation(data, content) {
  if (!data.attending && !content.meet) return "skipped"; // events with a Meet link: everyone gets the link
  if (!content.rsvp.confirmation) throw new Error("rsvp.confirmation in public/js/content.js is missing");
  await sendMail({ to: data.email, ...buildConfirmationEmail(data, content) });
}

// 3) Make scenario webhook — every submission
async function sendToMake(data, content) {
  const url = process.env.MAKE_WEBHOOK_URL;
  if (!url) {
    console.warn("[make] MAKE_WEBHOOK_URL not set — skipping webhook");
    return "skipped";
  }
  const payload = {
    status: data.attending ? content.rsvp.attendingYes : content.rsvp.attendingNo,
    full_name: data.name,
    company_job: data.company,
    phone: data.phone,
    email: data.email,
    get_updates: data.consent,
    date: data.submittedAt.toISOString(),
    conference_name: content.eventName || content.hero.title
  };
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10000)
  });
  if (!res.ok) throw new Error(`Make webhook responded ${res.status}`);
  console.log(`[make] webhook accepted (${res.status})`);
}

/* ---------- Validation ---------- */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function validateRsvp(body) {
  const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const data = {
    // body.coming ("כן"/"לא"), body.updates and the extra fields come from the industry-ai and solidworks pages
    attending: body.attending === true || body.coming === "כן",
    name: str(body.name, 100),
    company: str(body.company, 150),
    phone: str(body.phone, 30),
    email: str(body.email, 200),
    consent: body.consent === true || body.updates === true,
    role: str(body.role, 50),
    size: str(body.size, 20),
    count: str(body.count, 10),
    source: str(body.source, 20) || "form",
    event: ["zoom", "industry", "solidworks"].includes(body.event) ? body.event : "",
    submittedAt: new Date()
  };
  const digits = data.phone.replace(/\D/g, "");
  if (data.name.length < 2) return { error: "name" };
  if (!EMAIL_RE.test(data.email)) return { error: "email" };
  if (digits.length < 9 || digits.length > 12) return { error: "phone" };
  return { data };
}

// Simple per-IP limit so the endpoint can't be used to flood the inbox
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX = 5;
const hits = new Map();

function rateLimited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > RATE_MAX;
}

/* ---------- HTTP ---------- */

function sendJson(res, status, obj) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(obj));
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error("too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
}

async function handleRsvp(req, res) {
  if (rateLimited(req.socket.remoteAddress)) return sendJson(res, 429, { ok: false, error: "rate_limited" });

  let body;
  try {
    body = await readJson(req);
  } catch {
    return sendJson(res, 400, { ok: false, error: "bad_request" });
  }

  const { data, error } = validateRsvp(body || {});
  if (error) return sendJson(res, 400, { ok: false, error });

  let content;
  try {
    content = loadContent(data.event); // re-read so edits to content.js apply without a restart
  } catch (err) {
    console.error("[rsvp] failed to load content:", err.message);
    return sendJson(res, 500, { ok: false, error: "server_error" });
  }

  let saved = null;
  try {
    saved = await addRegistrant(data, content);
    if (saved && !saved.crm) console.warn("[rsvp] saved on the site, but the CRM was not told (see the row on the site)");
  } catch (err) {
    console.error("[rsvp] saving on the site failed:", err.message);
  }

  const [notification, confirmation, make] = await Promise.allSettled([
    sendNotification(data, content),
    sendConfirmation(data, content),
    sendToMake(data, content)
  ]);
  if (notification.status === "rejected") console.error("[rsvp] notification email failed:", notification.reason.message);
  if (confirmation.status === "rejected") console.error("[rsvp] confirmation email failed:", confirmation.reason.message);
  if (make.status === "rejected") console.error("[rsvp] Make webhook failed:", make.reason.message);

  // Tick "confirmation sent" on the site
  if (saved && confirmation.status === "fulfilled" && confirmation.value !== "skipped") {
    await mark(saved.id, "confirmation").catch((err) => console.error("[rsvp] site mark failed:", err.message));
  }

  // The RSVP counts as received if it reached the team by email, the site or Make
  const recorded =
    notification.status === "fulfilled" || Boolean(saved) || (make.status === "fulfilled" && make.value !== "skipped");
  if (!recorded) return sendJson(res, 500, { ok: false, error: "send_failed" });
  sendJson(res, 200, { ok: true });
}

// GET /api/reminders — called by Vercel cron at 08:00 Israel time (vercel.json).
// Sends today's reminder (content.reminders[].date) to everyone registered on the site who hasn't had it,
// and ticks it there, so a second run the same day sends nothing new.
// Vercel sends "Authorization: Bearer <CRON_SECRET>". ?date=YYYY-MM-DD overrides today (testing).
// Each event has its own reminder dates, so at most one of them sends on a given day.
const REMINDER_EVENTS = ["industry", "solidworks"];

async function handleReminders(req, res) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) return sendJson(res, 401, { ok: false });

  const params = new URL(req.url, "http://localhost").searchParams;
  const today = params.get("date") || new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date());
  let content = null;
  let i = -1;
  for (const key of REMINDER_EVENTS) {
    const c = loadContent(key);
    const at = (c.reminders || []).findIndex((r) => r.date === today);
    if (at >= 0) {
      content = c;
      i = at;
      break;
    }
  }
  if (i < 0) return sendJson(res, 200, { ok: true, date: today, sent: 0, note: "no reminder today" });

  const column = `reminder${i + 1}`;
  let rows;
  try {
    rows = await listRegistrants(content.eventKey);
  } catch (err) {
    console.error("[reminders] reading the registrants failed:", err.message);
    return sendJson(res, 500, { ok: false, error: "registrants" });
  }

  // ponytail: one email at a time; fine for a few hundred registrants, batch if it ever times out
  let sent = 0;
  let failed = 0;
  for (const r of rows) {
    if (r[`${column}At`] || !EMAIL_RE.test(r.email)) continue;
    try {
      await sendMail({ to: r.email, ...buildConfirmationEmail(r, content, content.reminders[i], { invite: false }) });
      await mark(r.id, column);
      sent++;
    } catch (err) {
      failed++;
      console.error(`[reminders] ${column} to ${r.email} failed:`, err.message);
    }
  }
  console.log(`[reminders] ${today} ${content.eventKey} ${column}: sent ${sent}, failed ${failed}`);
  sendJson(res, failed ? 500 : 200, { ok: !failed, date: today, event: content.eventKey, reminder: i + 1, sent, failed });
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".webp": "image/webp"
};

function serveStatic(req, res) {
  let urlPath;
  try {
    urlPath = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  } catch {
    res.writeHead(400);
    return res.end("Bad request");
  }
  if (urlPath === "/") urlPath = "/index.html";
  if (urlPath === "/zoom" || urlPath === "/zoom/") urlPath = "/zoom/index.html";
  if (urlPath === "/solidworks" || urlPath === "/solidworks/") urlPath = "/solidworks/index.html";

  // Only files inside public/ are served — keeps .env, server.js, node_modules etc. private
  const filePath = path.normalize(path.join(PUBLIC_DIR, urlPath));
  if (!filePath.startsWith(PUBLIC_DIR + path.sep)) {
    res.writeHead(404);
    return res.end("Not found");
  }

  fs.readFile(filePath, (err, buf) => {
    if (err) {
      res.writeHead(404);
      return res.end("Not found");
    }
    res.writeHead(200, { "Content-Type": MIME[path.extname(filePath).toLowerCase()] || "application/octet-stream" });
    res.end(buf);
  });
}

const server = http.createServer((req, res) => {
  if (req.url === "/api/rsvp") {
    if (req.method !== "POST") return sendJson(res, 405, { ok: false, error: "method_not_allowed" });
    return handleRsvp(req, res);
  }
  if (req.url.startsWith("/api/reminders")) {
    if (req.method !== "GET") return sendJson(res, 405, { ok: false, error: "method_not_allowed" });
    return handleReminders(req, res);
  }
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405);
    return res.end();
  }
  serveStatic(req, res);
});

server.listen(PORT, () => {
  console.log(`Landing page running at http://localhost:${PORT}`);
  if (DRY_RUN) console.log("SMTP_HOST not set — RSVP emails will be printed here instead of sent (dry-run).");
});
