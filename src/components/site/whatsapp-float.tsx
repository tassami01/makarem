import { getSettings } from "@/lib/data/catalog";
import { whatsappLink } from "@/lib/booking/phone";
import type { Dictionary } from "@/lib/i18n";
import { WhatsAppIcon } from "./whatsapp-icon";

/** Floating WhatsApp contact. Hidden until a WhatsApp number is configured. */
export async function WhatsAppFloat({ dict }: { dict: Dictionary }) {
  const settings = await getSettings();
  const href = whatsappLink(settings.whatsapp_number, dict.whatsapp.defaultMessage);
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={dict.whatsapp.button}
      className="fixed bottom-5 end-5 z-30 inline-flex h-14 w-14 items-center justify-center rounded-full bg-[#1f8f55] text-white shadow-[0_10px_30px_rgb(0_0_0/0.45)] transition-transform duration-300 hover:scale-105 md:bottom-8 md:end-8"
    >
      <WhatsAppIcon size={26} />
    </a>
  );
}
