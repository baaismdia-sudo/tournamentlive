import { log } from "../../lib/observability/logger";

/**
 * Lightweight user-agent parsing — good enough for "Chrome on Windows,
 * mobile" style login-history display without pulling in a full UA-parser
 * dependency. Not exhaustive, but covers the common browsers/OSes/devices.
 */
export function parseDeviceInfo(userAgent: string) {
  const browser = /Edg\//.test(userAgent) ? "Edge" : /Chrome\//.test(userAgent) ? "Chrome" : /Firefox\//.test(userAgent) ? "Firefox" : /Safari\//.test(userAgent) ? "Safari" : "Unknown browser";
  const os = /Windows/.test(userAgent) ? "Windows" : /Mac OS X/.test(userAgent) ? "macOS" : /Android/.test(userAgent) ? "Android" : /iPhone|iPad/.test(userAgent) ? "iOS" : /Linux/.test(userAgent) ? "Linux" : "Unknown OS";
  const device = /Mobi/.test(userAgent) ? "Mobile" : /Tablet|iPad/.test(userAgent) ? "Tablet" : "Desktop";
  return { browser, os, device };
}

/**
 * Best-effort public IP lookup via a client-side call to a free IP-echo
 * service. This is the real-world approach for capturing IP from a pure
 * SPA (Postgres never sees the browser's IP on a client-side insert) —
 * it can fail or be blocked by an ad blocker, so callers must treat a
 * null return as "IP unavailable," not an error.
 */
export async function getClientIp(): Promise<string | null> {
  const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),3000);
  try {
    const res = await fetch("https://api.ipify.org?format=json",{signal:controller.signal});
    if (!res.ok) {
      log.warn("thirdparty.ipify.bad_status", { status: res.status });
      return null;
    }
    const data = await res.json();
    return data.ip ?? null;
  } catch (err) {
    // Third-party call: ad-blockers and offline users make this fail routinely, so a warning
    // (not an issue) — but it explains why login_history.ip_address is sometimes empty.
    log.warn("thirdparty.ipify.failed", { errorMessage: err instanceof Error ? err.message : "failed" });
    return null;
  } finally {clearTimeout(timer);}
}
