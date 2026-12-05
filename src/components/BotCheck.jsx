"use client";

// Bot protection for lead forms (Cloudflare Turnstile).
//
// Bots were sending fake leads straight to backend.adiance.com, many a
// minute, each one emailing the team. Every lead form now:
//   1. renders <BotCheck ref={botRef} /> inside the form. Cloudflare checks
//      the visitor in the background and only shows a checkbox when unsure.
//   2. on submit, gets a one-time token with `await botRef.current.getToken()`
//   3. sends the token and the form data with sendLead() to our own
//      /api/lead route (app/api/lead/route.js). That route asks Cloudflare
//      whether the token is real, and only then passes the data on to the
//      backend.
//   4. calls botRef.current.reset() after every attempt, because a token
//      can be used only once.
//
// Keys: the Turnstile site key is below (NEXT_PUBLIC_TURNSTILE_SITE_KEY
// overrides it). The secret key is never in the code: the server reads it
// from TURNSTILE_SECRET_KEY, which the deploy workflow adds to .env from the
// GitHub secret of the same name.

import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

// The site key is public (every visitor's browser sees it), so it is kept
// in the code as well. The environment variable, if set, wins.
const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "0x4AAAAAAGg_ZRTM0lM_w0Oe";

const SCRIPT_SRC =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

let scriptPromise = null;

function loadTurnstile() {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = SCRIPT_SRC;
      script.async = true;
      script.onload = () =>
        window.turnstile
          ? resolve(window.turnstile)
          : reject(new Error("Turnstile did not load"));
      script.onerror = () => {
        scriptPromise = null; // let the next form try again
        script.remove();
        reject(new Error("Turnstile did not load"));
      };
      document.head.appendChild(script);
    });
  }
  return scriptPromise;
}

const BotCheck = forwardRef(function BotCheck({ action = "lead", style }, ref) {
  const boxRef = useRef(null);
  const widgetId = useRef(null);
  const token = useRef("");
  const waiting = useRef([]);

  useEffect(() => {
    if (!SITE_KEY) return undefined;
    let cancelled = false;

    const setToken = (value) => {
      token.current = value || "";
      if (token.current) {
        waiting.current.forEach((resolve) => resolve(token.current));
        waiting.current = [];
      }
    };

    loadTurnstile()
      .then((turnstile) => {
        if (cancelled || !boxRef.current) return;
        widgetId.current = turnstile.render(boxRef.current, {
          sitekey: SITE_KEY,
          action,
          appearance: "interaction-only", // hidden unless Cloudflare needs a click
          callback: setToken,
          "expired-callback": () => setToken(""),
          "error-callback": () => setToken(""),
        });
      })
      .catch(() => {
        /* getToken() resolves to "" and the form shows an error */
      });

    return () => {
      cancelled = true;
      if (widgetId.current != null) {
        try {
          window.turnstile?.remove(widgetId.current);
        } catch (e) {
          /* ignore */
        }
        widgetId.current = null;
      }
      token.current = "";
    };
  }, [action]);

  useImperativeHandle(
    ref,
    () => ({
      // Resolves to the token, waiting up to `timeoutMs` while Cloudflare
      // finishes its check. Resolves to "" if no token arrives in time.
      getToken(timeoutMs = 10000) {
        if (token.current) return Promise.resolve(token.current);
        if (!SITE_KEY) return Promise.resolve("");
        return new Promise((resolve) => {
          const done = (value) => {
            clearTimeout(timer);
            resolve(value);
          };
          const timer = setTimeout(() => {
            waiting.current = waiting.current.filter((fn) => fn !== done);
            resolve("");
          }, timeoutMs);
          waiting.current.push(done);
        });
      },
      // Tokens work once. Call after every submit attempt.
      reset() {
        token.current = "";
        if (widgetId.current != null) {
          try {
            window.turnstile?.reset(widgetId.current);
          } catch (e) {
            /* ignore */
          }
        }
      },
    }),
    []
  );

  return <div ref={boxRef} className="bot-check" style={style} />;
});

export default BotCheck;

export const BOT_CHECK_FAILED_MESSAGE =
  "We couldn't confirm you're not a robot. Please try again.";

// Send one or more backend requests through /api/lead with a single token.
// `requests` is a list like [{ to: "crm-lead", body: {...} }]; see TARGETS in
// app/api/lead/route.js for the allowed names.
// Resolves to one result per request: { to, ok, status, data }, where status
// and data are what the backend answered. Throws an Error with a message fit
// to show the visitor if the bot check, rate limit or network fails.
export async function sendLead(token, requests) {
  if (!token) {
    const err = new Error(BOT_CHECK_FAILED_MESSAGE);
    err.status = 403;
    throw err;
  }
  let res;
  try {
    res = await fetch("/api/lead", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, requests }),
    });
  } catch (e) {
    throw new Error("Network error. Please check your connection and try again.");
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !Array.isArray(json.results)) {
    const err = new Error(json.message || "Something went wrong. Please try again.");
    err.status = res.status;
    throw err;
  }
  return json.results;
}
