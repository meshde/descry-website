// POST /api/request
//
// Takes the site's two request forms (assets/request-form.js):
//   pr_walkthrough  a visitor wants a walkthrough of their own pull request
//   waitlist        a visitor wants to hear when Descry runs on Windows or Linux
//
// Each accepted request becomes a row in the D1 `requests` table
// (migrations/0001_create_requests.sql). Needs, in the Pages project settings:
//   DB                D1 database binding
//   TURNSTILE_SECRET  secret key of the site's Turnstile widget
// When running `wrangler pages dev` locally, TURNSTILE_SECRET goes in .dev.vars.
//
// The checks here are mirrored in assets/request-form.js for instant
// feedback, and the error messages match.

const TYPES = new Set(["waitlist", "pr_walkthrough"]);
const PLATFORMS = new Set(["windows", "linux", "both"]);
const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function cleanEmail(value) {
  const email = typeof value === "string" ? value.trim().toLowerCase() : "";
  return email.length <= 254 && EMAIL_RE.test(email) ? email : null;
}

// Any http(s) link with a host is accepted, whatever the code host. A link
// typed without its scheme ("github.com/…") gets https:// in front.
function cleanUrl(value) {
  let text = typeof value === "string" ? value.trim() : "";
  if (!text || text.length > 2000 || /\s/.test(text)) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(text)) text = "https://" + text;
  let url;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (!url.hostname.includes(".") && url.hostname !== "localhost") return null;
  return url.href;
}

function reply(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function fieldError(field, error) {
  return reply(400, { ok: false, field, error });
}

async function passesTurnstile(token, secret, ip) {
  if (typeof token !== "string" || !token) return false;
  const form = new FormData();
  form.append("secret", secret);
  form.append("response", token);
  if (ip) form.append("remoteip", ip);
  try {
    const res = await fetch(SITEVERIFY_URL, { method: "POST", body: form });
    const outcome = await res.json();
    return outcome.success === true;
  } catch {
    return false;
  }
}

export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return reply(400, { ok: false, error: "Expected a JSON body." });
  }
  if (!body || typeof body !== "object") {
    return reply(400, { ok: false, error: "Expected a JSON body." });
  }

  const type = body.type;
  if (!TYPES.has(type)) {
    return reply(400, { ok: false, error: "Unknown request type." });
  }

  // Bots fill every field, people never see this one. Tell the bot it worked.
  if (typeof body.website === "string" && body.website.trim() !== "") {
    return reply(200, { ok: true });
  }

  const email = cleanEmail(body.email);
  if (!email) return fieldError("email", "That doesn't look like an email address.");

  let platforms = null;
  let prUrl = null;
  if (type === "waitlist") {
    if (!PLATFORMS.has(body.platforms)) {
      return fieldError("platforms", "Pick Windows, Linux or both.");
    }
    platforms = body.platforms;
  } else {
    prUrl = cleanUrl(body.pr_url);
    if (!prUrl) return fieldError("pr_url", "That doesn't look like a link.");
  }

  if (!env.DB || !env.TURNSTILE_SECRET) {
    return reply(503, { ok: false, error: "Requests aren't open yet. Please try again later." });
  }

  const ip = request.headers.get("CF-Connecting-IP");
  if (!(await passesTurnstile(body.turnstile_token, env.TURNSTILE_SECRET, ip))) {
    return reply(403, {
      ok: false,
      error: "We couldn't confirm you're a person. Please try again.",
    });
  }

  try {
    // A repeat of a pending request hits the requests_one_pending index and
    // is skipped. The visitor gets the same success either way.
    await env.DB.prepare(
      `INSERT OR IGNORE INTO requests
         (id, created_at, type, email, platforms, pr_url, user_agent, country)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        crypto.randomUUID(),
        new Date().toISOString(),
        type,
        email,
        platforms,
        prUrl,
        (request.headers.get("User-Agent") || "").slice(0, 500) || null,
        request.cf?.country ?? null
      )
      .run();
  } catch {
    return reply(500, { ok: false, error: "Something went wrong on our side. Please try again." });
  }

  return reply(200, { ok: true });
}
