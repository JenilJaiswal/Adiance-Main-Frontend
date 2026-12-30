// Lead forms post here instead of straight to backend.adiance.com.
//
// Each request carries a Cloudflare Turnstile token from <BotCheck />
// (src/components/BotCheck.jsx). This route rate-limits by IP, asks
// Cloudflare whether the token is real (src/server/botGuard.js), and only
// then forwards the form data to the backend.
//
// Environment (server), besides the ones in src/server/botGuard.js:
//   LEAD_FORWARD_KEY      Optional shared secret, sent to the backend as the
//                         `x-lead-key` header. Once the backend refuses lead
//                         requests without it, bots can't skip this route by
//                         calling the backend directly.
//   LEAD_BACKEND_ORIGIN   Optional, default https://backend.adiance.com

import { NextResponse } from "next/server";
import { BOT_MESSAGE, clientIp, guard } from "@/server/botGuard";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const BACKEND_ORIGIN = (
  process.env.LEAD_BACKEND_ORIGIN || "https://backend.adiance.com"
).replace(/\/+$/, "");

// The only backend endpoints this route will call.
const TARGETS = {
  "send-email-adiance": "/api/send-email-adiance",
  "crm-lead": "/api/crm-lead",
  "dealer-contact": "/api/dealer-contact",
  "buyback-form": "/api/buy-back/buyback-form",
};

const FORWARD_KEY = process.env.LEAD_FORWARD_KEY || "";
const MAX_BODY_BYTES = 50 * 1024;

async function forward(to, body, ip, userAgent) {
  const headers = { "Content-Type": "application/json" };
  if (FORWARD_KEY) headers["x-lead-key"] = FORWARD_KEY;
  if (ip) headers["x-forwarded-for"] = ip;
  if (userAgent) headers["user-agent"] = userAgent;
  try {
    const res = await fetch(`${BACKEND_ORIGIN}${TARGETS[to]}`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    });
    const text = await res.text();
    let data = text;
    try {
      data = JSON.parse(text);
    } catch (e) {
      /* keep text */
    }
    return { to, ok: res.ok, status: res.status, data };
  } catch (e) {
    console.error(`[api/lead] backend ${to} unreachable:`, e?.message || e);
    return { to, ok: false, status: 502, data: null };
  }
}

const reply = (status, message) => NextResponse.json({ message }, { status });

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export async function POST(request) {
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) return reply(413, "Your message is too long.");

  let payload;
  try {
    payload = JSON.parse(raw);
  } catch (e) {
    return reply(400, "Invalid request.");
  }

  const { token, requests } = payload || {};
  const validRequests =
    Array.isArray(requests) &&
    requests.length >= 1 &&
    requests.length <= Object.keys(TARGETS).length &&
    new Set(requests.map((r) => r?.to)).size === requests.length &&
    requests.every((r) => isPlainObject(r) && TARGETS[r.to] && isPlainObject(r.body));
  if (!validRequests) return reply(400, BOT_MESSAGE);

  const blocked = await guard(request, token, "api/lead");
  if (blocked) return reply(blocked.status, blocked.message);

  const ip = clientIp(request);
  const userAgent = request.headers.get("user-agent") || "";
  const results = await Promise.all(
    requests.map((r) => forward(r.to, r.body, ip, userAgent))
  );
  return NextResponse.json({ ok: results.every((r) => r.ok), results });
}
