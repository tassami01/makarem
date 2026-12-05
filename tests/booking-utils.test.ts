import { describe, expect, it } from "vitest";
import { normalizePhone, whatsappLink } from "@/lib/booking/phone";
import { addDays, formatMoney, nightsBetween } from "@/lib/booking/format";
import { reservationInput } from "@/lib/booking/schema";

describe("normalizePhone", () => {
  it.each([
    ["0555 12 34 56", "+213555123456"],
    ["0661-12-34-56", "+213661123456"],
    ["+213 770 12 34 56", "+213770123456"],
    ["00213555123456", "+213555123456"],
    ["021 92 11 22", "+21321921122"],
    ["+33 6 12 34 56 78", "+33612345678"],
  ])("%s -> %s", (input, expected) => expect(normalizePhone(input)).toBe(expected));

  it.each(["123", "0855123456", "abc", "+213 12"])("rejects %s", (input) => expect(normalizePhone(input)).toBeNull());

  it("builds wa.me links", () => {
    expect(whatsappLink("0555 12 34 56", "Bonjour")).toBe("https://wa.me/213555123456?text=Bonjour");
    expect(whatsappLink(null)).toBeNull();
  });
});

describe("dates and money", () => {
  it("counts nights across months and years", () => {
    expect(nightsBetween("2026-12-30", "2027-01-02")).toBe(3);
    expect(addDays("2027-02-28", 1)).toBe("2027-03-01");
  });
  it("formats DZD", () => {
    expect(formatMoney(12500, "DZD")?.replace(/\s/g, " ")).toBe("12 500 DA");
    expect(formatMoney(null)).toBeNull();
  });
});

describe("reservationInput", () => {
  const base = {
    roomTypeId: "00000000-0000-4000-8000-000000000001",
    checkIn: "2027-01-10",
    checkOut: "2027-01-12",
    adults: 2,
    children: 0,
    fullName: "Amine Benali",
    phone: "0555 12 34 56",
    acceptPolicies: true,
  };
  it("accepts and normalises a valid booking", () => {
    const r = reservationInput.parse({ ...base, email: "  Amine@Example.DZ " });
    expect(r.phone).toBe("+213555123456");
    expect(r.email).toBe("amine@example.dz");
  });
  it("rejects reversed dates, bad phone and missing consent", () => {
    expect(reservationInput.safeParse({ ...base, checkOut: "2027-01-09" }).success).toBe(false);
    expect(reservationInput.safeParse({ ...base, phone: "12" }).success).toBe(false);
    expect(reservationInput.safeParse({ ...base, acceptPolicies: false }).success).toBe(false);
  });
});
