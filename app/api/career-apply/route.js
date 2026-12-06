// The careers form (src/components/career/components/CareerOportunity.js)
// posts here, with the resume file, instead of straight to vmukti.com.
// The Cloudflare Turnstile token arrives as the `cf_token` form field; it is
// checked (src/server/botGuard.js) and removed before the form is forwarded.
//
// Environment (server):
//   CAREER_BACKEND_URL    Optional, default
//                         https://vmukti.com/backend/api/send-email-career-adiance
//   LEAD_FORWARD_KEY      Optional, sent as the `x-lead-key` header (see
//                         app/api/lead/route.js)

import { NextResponse } from "next/server";
import { clientIp, guard } from "@/server/botGuard";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const CAREER_BACKEND_URL =
  process.env.CAREER_BACKEND_URL ||
  "https://vmukti.com/backend/api/send-email-career-adiance";
const FORWARD_KEY = process.env.LEAD_FORWARD_KEY || "";
const MAX_BYTES = 15 * 1024 * 1024; // form fields + resume

const reply = (status, message) => NextResponse.json({ message }, { status });

export async function POST(request) {
  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > MAX_BYTES) return reply(413, "Your resume file is too large.");

  let form;
  try {
    form = await request.formData();
  } catch (e) {
    return reply(400, "Invalid request.");
  }

  const token = form.get("cf_token");
  form.delete("cf_token");

  const blocked = await guard(request, token, "api/career-apply");
  if (blocked) return reply(blocked.status, blocked.message);

  const headers = {};
  if (FORWARD_KEY) headers["x-lead-key"] = FORWARD_KEY;
  const ip = clientIp(request);
  if (ip) headers["x-forwarded-for"] = ip;

  try {
    const res = await fetch(CAREER_BACKEND_URL, {
      method: "POST",
      headers,
      body: form, // fetch sets the multipart boundary itself
      cache: "no-store",
      signal: AbortSignal.timeout(30000),
    });
    const text = await res.text();
    // Pass the backend's answer through unchanged, so the form behaves as before
    return new NextResponse(text, {
      status: res.status,
      headers: { "Content-Type": res.headers.get("content-type") || "application/json" },
    });
  } catch (e) {
    console.error("[api/career-apply] backend unreachable:", e?.message || e);
    return reply(502, "Failed to submit application. Please try again.");
  }
}
