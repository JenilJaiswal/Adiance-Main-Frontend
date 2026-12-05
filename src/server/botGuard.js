// Server-side bot protection shared by the form routes
// (app/api/lead/route.js, app/api/career-apply/route.js):
// a per-IP rate limit and the Cloudflare Turnstile token check.
//
// Environment (server):
//   TURNSTILE_SECRET_KEY  Cloudflare Turnstile secret key. Required in
//                         production; without it every submission is refused.
//   LEAD_RATE_LIMIT       Optional, submissions per IP per 10 minutes (default 10)

const TEST_SECRET = "1x0000000000000000000000000000000AA"; // pairs with the test site key
const SECRET =
  process.env.TURNSTILE_SECRET_KEY ||
  (process.env.NODE_ENV !== "production" ? TEST_SECRET : "");

export const BOT_MESSAGE = "We couldn't confirm you're not a robot. Please try again.";
export const NOT_CONFIGURED_MESSAGE =
  "The form is temporarily unavailable. Please email contact@adiance.com.";
export const RATE_LIMIT_MESSAGE =
  "Too many submissions. Please try again in a few minutes.";

export const isConfigured = () => Boolean(SECRET);

const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = Number(process.env.LEAD_RATE_LIMIT) || 10;
const hits = new Map(); // ip -> timestamps of recent submissions

export function clientIp(request) {
  const h = request.headers;
  return (
    h.get("cf-connecting-ip") ||
    h.get("x-real-ip") ||
    (h.get("x-forwarded-for") || "").split(",")[0].trim() ||
    ""
  );
}

export function isRateLimited(ip) {
  if (!ip) return false;
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  const limited = recent.length >= MAX_PER_WINDOW;
  if (!limited) recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) {
    for (const [key, times] of hits) {
      if (!times.some((t) => now - t < WINDOW_MS)) hits.delete(key);
    }
  }
  return limited;
}

export function isTokenShaped(token) {
  return typeof token === "string" && token.length > 0 && token.length <= 2048;
}

export async function verifyToken(token, ip) {
  const form = new URLSearchParams({ secret: SECRET, response: token });
  if (ip) form.set("remoteip", ip);
  try {
    const res = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      { method: "POST", body: form, cache: "no-store", signal: AbortSignal.timeout(8000) }
    );
    const data = await res.json();
    return { ok: data.success === true, codes: data["error-codes"] || [] };
  } catch (e) {
    return { ok: false, codes: ["siteverify-unreachable"] };
  }
}

// Runs every check in order. Returns null when the request may go on, or
// { status, message } to send back to the visitor.
export async function guard(request, token, logTag) {
  if (!isTokenShaped(token)) return { status: 400, message: BOT_MESSAGE };
  if (!isConfigured()) {
    console.error(`[${logTag}] TURNSTILE_SECRET_KEY is not set; refusing submissions.`);
    return { status: 503, message: NOT_CONFIGURED_MESSAGE };
  }
  const ip = clientIp(request);
  if (isRateLimited(ip)) return { status: 429, message: RATE_LIMIT_MESSAGE };
  const check = await verifyToken(token, ip);
  if (!check.ok) {
    console.warn(`[${logTag}] bot check failed (${check.codes.join(",")}) ip=${ip || "?"}`);
    return { status: 403, message: BOT_MESSAGE };
  }
  return null;
}
