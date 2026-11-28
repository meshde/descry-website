// POST /api/install-event
//
// install.sh calls this when it starts, finishes, or fails, so the site's
// PostHog project can count real installs. Terminal runs have no browser,
// so these can't come from analytics.js.
//
// The PostHog token comes from the POSTHOG_TOKEN environment variable, set
// in the Cloudflare Pages project settings (or .dev.vars when running
// `wrangler pages dev` locally). Without it, events are accepted and dropped.
//
// Nothing identifying is forwarded: each event gets a fresh random id, no
// IP address, and only the visitor's country as Cloudflare reports it.

const EVENTS = new Set(["install_started", "install_completed", "install_failed"]);
const POSTHOG_CAPTURE_URL = "https://us.i.posthog.com/i/v0/e/";

export async function onRequestPost({ request, env, waitUntil }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return new Response("Expected a JSON body.", { status: 400 });
  }

  if (!body || !EVENTS.has(body.event)) {
    return new Response("Unknown event.", { status: 400 });
  }

  if (env.POSTHOG_TOKEN) {
    const event = {
      api_key: env.POSTHOG_TOKEN,
      event: body.event,
      distinct_id: crypto.randomUUID(),
      properties: {
        version: typeof body.version === "string" ? body.version.slice(0, 32) : undefined,
        reason: typeof body.reason === "string" ? body.reason.slice(0, 200) : undefined,
        country: request.cf?.country,
        $process_person_profile: false,
        $ip: null,
      },
    };
    // Respond to the installer right away. Forwarding finishes in the background.
    waitUntil(
      fetch(POSTHOG_CAPTURE_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(event),
      }).catch(() => {})
    );
  }

  return new Response(null, { status: 204 });
}
