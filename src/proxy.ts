import { NextResponse, type NextRequest } from "next/server";
import { defaultLocale } from "@/lib/i18n/config";

export function proxy(request: NextRequest) {
  // The customer site lives under a locale prefix (/fr today, /ar later).
  if (request.nextUrl.pathname === "/") {
    return NextResponse.redirect(new URL(`/${defaultLocale}`, request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/"],
};
