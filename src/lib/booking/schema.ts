import { z } from "zod";
import { normalizePhone } from "./phone";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "invalid_date");

export const availabilityQuery = z
  .object({
    checkIn: isoDate,
    checkOut: isoDate,
    adults: z.coerce.number().int().min(1).max(20).default(1),
    children: z.coerce.number().int().min(0).max(20).default(0),
    roomId: z.uuid().optional(),
  })
  .refine((v) => v.checkOut > v.checkIn, { message: "invalid_dates", path: ["checkOut"] });

export const reservationInput = z
  .object({
    roomId: z.uuid(),
    checkIn: isoDate,
    checkOut: isoDate,
    adults: z.coerce.number().int().min(1).max(20),
    children: z.coerce.number().int().min(0).max(20).default(0),
    lastName: z.string().trim().min(2, "last_name_too_short").max(60),
    firstName: z.string().trim().min(2, "first_name_too_short").max(60),
    idNumber: z
      .string()
      .transform((v) => v.replace(/[\s.-]/g, "").toUpperCase())
      .pipe(z.string().regex(/^[A-Z0-9]{6,20}$/, "invalid_id_number")),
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
  .refine((v) => v.checkOut > v.checkIn, { message: "invalid_dates", path: ["checkOut"] })
  .transform((v) => ({ ...v, fullName: `${v.lastName} ${v.firstName}` }));

export type ReservationInput = z.infer<typeof reservationInput>;
