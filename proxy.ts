import { NextResponse, type NextRequest } from "next/server";
import {
  ANALYTICS_VISITOR_COOKIE_MAX_AGE_SECONDS,
  ANALYTICS_VISITOR_COOKIE_NAME,
  createVisitorId,
  isVisitorId,
} from "@/lib/visitor-cookie";
import { getLocaleFromCountry, isLocale, LOCALE_COOKIE_NAME, LOCALE_HINT_COOKIE_NAME } from "@/lib/locale";
import {
  KIDS_MODE_ENABLED_HINT_COOKIE,
  KIDS_MODE_PIN_HINT_COOKIE,
  KIDS_MODE_STATE_COOKIE_NAME,
} from "@/lib/kids-mode-client";

const canonicalHostname = new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://mu-komik.com").hostname;
const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

function visitorCookie(request: NextRequest, value: string) {
  return {
    name: ANALYTICS_VISITOR_COOKIE_NAME,
    value,
    httpOnly: true,
    maxAge: ANALYTICS_VISITOR_COOKIE_MAX_AGE_SECONDS,
    path: "/",
    sameSite: "lax" as const,
    secure: request.nextUrl.protocol === "https:",
  };
}

function hintCookie(request: NextRequest, name: string, value: string) {
  return {
    name,
    value,
    httpOnly: false,
    maxAge: ONE_YEAR_SECONDS,
    path: "/",
    sameSite: "lax" as const,
    secure: request.nextUrl.protocol === "https:",
  };
}

function clearHintCookie(request: NextRequest, name: string) {
  return {
    name,
    value: "",
    httpOnly: false,
    maxAge: 0,
    path: "/",
    sameSite: "lax" as const,
    secure: request.nextUrl.protocol === "https:",
  };
}

// Reads the enabled flag from the signed Kids Mode cookie without verifying it.
// The hint only drives client UI state; the server always verifies the signature.
function readKidsModeEnabledHint(token: string | undefined): boolean | null {
  if (!token || token.length > 2048) return null;
  const separator = token.lastIndexOf(".");
  if (separator < 1) return null;
  try {
    const base64 = token.slice(0, separator).replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    const payload: unknown = JSON.parse(atob(padded));
    if (!payload || typeof payload !== "object" || !("enabled" in payload)) return null;
    return typeof payload.enabled === "boolean" ? payload.enabled : null;
  } catch {
    return null;
  }
}

export function proxy(request: NextRequest) {
  const existingVisitorId = request.cookies.get(ANALYTICS_VISITOR_COOKIE_NAME)?.value;
  const visitorId = isVisitorId(existingVisitorId) ? existingVisitorId : createVisitorId();
  const shouldSetVisitor = visitorId !== existingVisitorId;

  if (shouldSetVisitor) request.cookies.set(ANALYTICS_VISITOR_COOKIE_NAME, visitorId);

  const forwardedProtocol = request.headers.get("x-forwarded-proto")?.split(",")[0].trim();
  const cloudflareVisitor = request.headers.get("cf-visitor");
  const isHttpRequest = request.nextUrl.protocol === "http:"
    || forwardedProtocol === "http"
    || (cloudflareVisitor !== null && /"scheme"\s*:\s*"http"/i.test(cloudflareVisitor));

  let response: NextResponse;
  if (request.nextUrl.hostname !== canonicalHostname || !isHttpRequest) {
    response = NextResponse.next({ request });
  } else {
    const secureUrl = request.nextUrl.clone();
    secureUrl.protocol = "https:";
    response = NextResponse.redirect(secureUrl, 308);
  }

  if (shouldSetVisitor) {
    const cookie = visitorCookie(request, visitorId);
    response.cookies.set(cookie.name, cookie.value, cookie);
  }

  if (request.method === "GET") {
    if (!isLocale(request.cookies.get(LOCALE_COOKIE_NAME)?.value)) {
      const localeHint = getLocaleFromCountry(request.headers.get("cf-ipcountry"));
      if (request.cookies.get(LOCALE_HINT_COOKIE_NAME)?.value !== localeHint) {
        const cookie = hintCookie(request, LOCALE_HINT_COOKIE_NAME, localeHint);
        response.cookies.set(cookie.name, cookie.value, cookie);
      }
    }

    const kidsModeEnabled = readKidsModeEnabledHint(request.cookies.get(KIDS_MODE_STATE_COOKIE_NAME)?.value);
    const enabledHint = request.cookies.get(KIDS_MODE_ENABLED_HINT_COOKIE)?.value;
    const pinHint = request.cookies.get(KIDS_MODE_PIN_HINT_COOKIE)?.value;
    if (kidsModeEnabled !== null) {
      const enabledValue = kidsModeEnabled ? "1" : "0";
      if (enabledHint !== enabledValue) {
        const cookie = hintCookie(request, KIDS_MODE_ENABLED_HINT_COOKIE, enabledValue);
        response.cookies.set(cookie.name, cookie.value, cookie);
      }
      if (pinHint !== "1") {
        const cookie = hintCookie(request, KIDS_MODE_PIN_HINT_COOKIE, "1");
        response.cookies.set(cookie.name, cookie.value, cookie);
      }
    } else if (enabledHint !== undefined || pinHint !== undefined) {
      for (const name of [KIDS_MODE_ENABLED_HINT_COOKIE, KIDS_MODE_PIN_HINT_COOKIE]) {
        const cookie = clearHintCookie(request, name);
        response.cookies.set(cookie.name, cookie.value, cookie);
      }
    }
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|manifest.webmanifest|sw.js|pwa/|.*\\.(?:ico|png|jpe?g|gif|svg|webp|avif|css|js|map|woff2?|ttf|otf|eot|mp3|mp4|webm|ogg|wav)$).*)",
  ],
};
