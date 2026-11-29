// Registrant list, kept on the main site (fleet-360/designLandingPage): /api/conferences/intake.
// The admin sees it at https://www.pro-algo.com/contracts/conferences. The site also tells the CRM.
// .env: CONF_INTAKE_SECRET (same value as on the site); CONF_API_URL only to point elsewhere (default www.pro-algo.com).
// Without CONF_INTAKE_SECRET every call is skipped (local dev).

const enabled = () => Boolean(process.env.CONF_INTAKE_SECRET);
const base = () => (process.env.CONF_API_URL || "https://www.pro-algo.com").replace(/\/$/, "");

async function call(method, payload, query = "") {
  const res = await fetch(`${base()}/api/conferences/intake${query}`, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.CONF_INTAKE_SECRET || ""}` },
    body: payload ? JSON.stringify(payload) : undefined,
    signal: AbortSignal.timeout(20000)
  });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`site ${res.status}: ${out.error || "no answer"}`);
  return out;
}

// One registration. Returns { id, crm } (crm: the site reported it to the CRM), or null when not configured.
async function addRegistrant(data, content) {
  if (!enabled()) return null;
  return call("POST", {
    action: "add",
    row: {
      event: content.eventKey || "event",
      eventName: content.eventName || content.hero.title,
      attending: data.attending,
      name: data.name,
      company: data.company,
      role: data.role,
      size: data.size,
      count: data.count,
      phone: data.phone,
      email: data.email,
      updates: data.consent,
      source: data.source
    }
  });
}

// mark: "confirmation" | "reminder1" | "reminder2" | "reminder3"
async function mark(id, what) {
  if (!enabled() || !id) return;
  await call("POST", { action: "mark", id, mark: what });
}

async function listRegistrants(event) {
  if (!enabled()) throw new Error("CONF_INTAKE_SECRET is not set");
  return (await call("GET", null, `?event=${encodeURIComponent(event)}`)).registrations;
}

module.exports = { addRegistrant, mark, listRegistrants };
