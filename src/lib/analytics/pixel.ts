/**
 * Meta (Facebook / Instagram) Pixel. Active only when NEXT_PUBLIC_META_PIXEL_ID
 * is set; otherwise every call is a no-op. Never send personal data
 * (name, phone, ID card number) in event parameters.
 */
export const META_PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID?.trim() || null;

type Fbq = (...args: unknown[]) => void;

export function track(event: "PageView" | "ViewContent" | "InitiateCheckout" | "Lead" | "Contact", params?: Record<string, string | number>) {
  if (!META_PIXEL_ID || typeof window === "undefined") return;
  const fbq = (window as unknown as { fbq?: Fbq }).fbq;
  if (fbq) fbq("track", event, params);
}
