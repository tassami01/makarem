import "server-only";

function optional(name: string): string | undefined {
  const v = process.env[name];
  return v && v.trim() !== "" ? v.trim() : undefined;
}

function required(name: string): string {
  const v = optional(name);
  if (!v) throw new Error(`Missing environment variable: ${name}`);
  return v;
}

export const serverEnv = {
  supabaseSecretKey: () => optional("SUPABASE_SECRET_KEY"),
  bookingAccessSecret: () => required("BOOKING_ACCESS_SECRET"),
  siteUrl: () => optional("NEXT_PUBLIC_SITE_URL") ?? "http://localhost:3000",
  whatsapp: () => {
    const token = optional("WHATSAPP_ACCESS_TOKEN");
    const phoneNumberId = optional("WHATSAPP_PHONE_NUMBER_ID");
    if (!token || !phoneNumberId) return null;
    return {
      token,
      phoneNumberId,
      apiVersion: optional("WHATSAPP_API_VERSION") ?? "v23.0",
      templateAdminNewBooking: optional("WHATSAPP_TEMPLATE_ADMIN_NEW_BOOKING"),
      templateCustomerStatus: optional("WHATSAPP_TEMPLATE_CUSTOMER_STATUS"),
      templateLang: optional("WHATSAPP_TEMPLATE_LANG") ?? "fr",
    };
  },
};

export const publicEnv = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabasePublishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
};
