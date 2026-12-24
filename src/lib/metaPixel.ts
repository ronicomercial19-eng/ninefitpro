import { CHECKOUT_PRODUCTS } from "./checkoutProducts";
import { validFbp } from "../../supabase/functions/_shared/adsContract";
export type StudentPlan = "basic" | "annual";
export type AdEvent = "PageView" | "ViewContent" | "InitiateCheckout" | "Purchase";

export function pixelRequest(pixel: string, allowed: boolean, name: AdEvent, eventId: string, plan?: StudentPlan) {
  if (!allowed || !/^\d{5,24}$/.test(pixel) || !/^[a-zA-Z0-9_-]{1,96}$/.test(eventId)) return null;
  if (plan !== undefined && plan !== "basic" && plan !== "annual") return null;
  if ((name === "InitiateCheckout" || name === "Purchase") && !plan) return null;
  const params = new URLSearchParams({id:pixel, ev:name, eid:eventId, noscript:"1"});
  if (name !== "PageView") {
    params.set("cd[content_ids]", JSON.stringify(plan ? [plan] : ["basic","annual"]));
    if (plan) {
      params.set("cd[value]", String(CHECKOUT_PRODUCTS[plan].amountCents / 100));
      params.set("cd[currency]", CHECKOUT_PRODUCTS[plan].currency);
    }
  }
  return "https://www.facebook.com/tr/?" + params.toString();
}

// Hostname gate by configuration, not by a hardcoded domain: set
// VITE_META_PIXEL_HOSTNAMES to the exact comma-separated hostnames that may
// measure (current host plus the own domain once it exists), then rebuild.
// Empty keeps only the legacy host so previews/staging never pollute the
// dataset and an own domain measures zero until it is listed on purpose.
const LEGACY_PIXEL_HOSTNAME = "ninefitpro.lovable.app";
export function pixelHostnameAllowed(hostname: string, configured?: string | null): boolean {
  const host = hostname.trim().toLowerCase();
  if (!host) return false;
  const listed = (configured ?? "")
    .split(/[\s,]+/)
    .map((entry) => entry.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, ""))
    .filter(Boolean);
  return listed.length ? listed.includes(host) : host === LEGACY_PIXEL_HOSTNAME;
}

// First-party _fbp/_fbc handling. The browser transport is an isolated
// image request (no Meta JS SDK), so nothing sets _fbp for us: after
// consent we mint/persist it ourselves in Meta's fb.1.<ts>.<random>
// format for CAPI matching. Never call ensureFbpCookie before consent.
export function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  for (const part of document.cookie.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) {
      try { return decodeURIComponent(rest.join("=")); } catch { return rest.join("="); }
    }
  }
  return null;
}

export function ensureFbpCookie(): string | null {
  if (typeof document === "undefined" || location.protocol !== "https:") return null;
  const existing = readCookie("_fbp");
  if (validFbp(existing)) return existing;
  const random = typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID().replace(/-/g, "")
    : Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
  const value = `fb.1.${Date.now()}.${random}`;
  if (!validFbp(value)) return null;
  // 90 days, first-party only; cleared on consent withdrawal.
  document.cookie = `_fbp=${encodeURIComponent(value)}; Max-Age=${90 * 24 * 60 * 60}; Path=/; SameSite=Lax; Secure`;
  return validFbp(readCookie("_fbp")) ? readCookie("_fbp") : value;
}

export function clearFbpCookie(): void {
  if (typeof document === "undefined") return;
  document.cookie = "_fbp=; Max-Age=0; Path=/; SameSite=Lax; Secure";
}

// Isolated image requests only. No third-party JS, auto-matching, DOM access or referrer.
// Fires only with recorded consent (allowed), both env flags on, HTTPS and
// a configured hostname. Refusal means this never runs.
const sent = new Set<string>();
export function sendPixel(allowed:boolean, name:AdEvent, eventId:string, plan?:StudentPlan) {
  if (!allowed || import.meta.env.VITE_ADS_MEASUREMENT !== "true" || import.meta.env.VITE_META_PIXEL_ENABLED !== "true") return;
  if (location.protocol !== "https:" ||
      !pixelHostnameAllowed(location.hostname, import.meta.env.VITE_META_PIXEL_HOSTNAMES)) return;
  const url = pixelRequest(import.meta.env.VITE_META_PIXEL_ID ?? "", allowed, name, eventId, plan);
  const key = "9fit:ads:" + eventId;
  if (!url || sent.has(key)) return;
  try { if (sessionStorage.getItem(key)) return; } catch { /* memory only */ }
  sent.add(key);
  const image = new Image();
  image.referrerPolicy = "no-referrer";
  image.onload = () => { try { sessionStorage.setItem(key,"1"); } catch { /* optional */ } };
  image.onerror = () => sent.delete(key);
  image.src = url;
}
