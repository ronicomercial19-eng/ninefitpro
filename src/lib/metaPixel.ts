import { CHECKOUT_PRODUCTS } from "./checkoutProducts";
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

// Isolated image requests only. No third-party JS, auto-matching, DOM access or referrer.
const sent = new Set<string>();
export function sendPixel(allowed:boolean, name:AdEvent, eventId:string, plan?:StudentPlan) {
  if (!allowed || import.meta.env.VITE_ADS_MEASUREMENT !== "true" || import.meta.env.VITE_META_PIXEL_ENABLED !== "true") return;
  if (location.protocol !== "https:" || location.hostname !== "ninefitpro.lovable.app") return;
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
