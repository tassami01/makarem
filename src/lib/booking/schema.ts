import { z } from "zod";
import { normalizePhone } from "./phone";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "invalid_date");

export const availabilityQuery = z
  .object({
    checkIn: isoDate,
    checkOut: isoDate,
    adults: z.coerce.number().int().min(1).max(20).default(1),
    children: z.coerce.number().int().min(0).max(20).default(0),
    roomTypeId: z.uuid().optional(),
  })
  .refine((v) => v.checkOut > v.checkIn, { message: "invalid_dates", path: ["checkOut"] });

export const reservationInput = z
  .object({
    roomTypeId: z.uuid(),
    checkIn: isoDate,
    checkOut: isoDate,
    adults: z.coerce.number().int().min(1).max(20),
    children: z.coerce.number().int().min(0).max(20).default(0),
    fullName: z.string().trim().min(2, "name_too_short").max(120),
    phone: z
      .string()
      .trim()
      .transform((v, ctx) => {
        const p = normalizePhone(v);
        if (!p) {
          ctx.addIssue({ code: "custom", message: "invalid_phone" });
          return z.NEVER;
        }
        return p;
      }),
    email: z
      .string()
      .trim()
      .max(160)
      .optional()
      .transform((v) => (v ? v.toLowerCase() : undefined))
      .pipe(z.email("invalid_email").optional()),
    note: z.string().trim().max(1000).optional(),
    arrivalWindow: z.enum(["before_14", "14_18", "18_22", "after_22"]).optional(),
    expectedTotal: z.coerce.number().nonnegative().optional(),
    acceptPolicies: z.literal(true, { message: "policies_required" }),
  })
  .refine((v) => v.checkOut > v.checkIn, { message: "invalid_dates", path: ["checkOut"] });

export type ReservationInput = z.infer<typeof reservationInput>;
