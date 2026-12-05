import "server-only";
import { createServiceClient } from "@/lib/supabase/admin";
import { serverEnv } from "@/lib/env";
import { formatMoney, formatDate } from "@/lib/booking/format";
import { whatsappDigits } from "@/lib/booking/phone";

/**
 * WhatsApp notifications through the Meta WhatsApp Business Cloud API.
 *
 * Rows in `notifications` are written by the database (status "queued").
 * This sender claims them and records the TRUE outcome:
 *  - "not_configured" when the API credentials or template are missing,
 *  - "sent" only when Meta returns a message id,
 *  - "failed" with the API's error otherwise.
 * Nothing is ever reported as sent without the provider's confirmation.
 */

type NotificationRow = {
  id: string;
  audience: "admin" | "customer";
  recipient: string | null;
  kind: string;
  payload: Record<string, unknown>;
  attempts: number;
};

type SendResult = { ok: true; messageId: string } | { ok: false; error: string; notConfigured?: boolean };

const STATUS_FR: Record<string, string> = {
  confirmed: "confirmée",
  rejected: "refusée",
  cancelled: "annulée",
};

function str(v: unknown) {
  return v === null || v === undefined || v === "" ? "—" : String(v);
}

/** Template body parameters, in the order the approved templates must use. */
function templateParams(n: NotificationRow): string[] {
  const p = n.payload;
  if (n.kind === "booking_created") {
    // {{1}} reference, {{2}} guest, {{3}} phone, {{4}} room, {{5}} arrival, {{6}} departure,
    // {{7}} nights, {{8}} guests, {{9}} total
    return [
      str(p.reference),
      str(p.guest_name),
      str(p.guest_phone),
      `${str(p.room_type)} (n° ${str(p.room)})`,
      p.check_in ? formatDate(String(p.check_in), "fr", "short") : "—",
      p.check_out ? formatDate(String(p.check_out), "fr", "short") : "—",
      str(p.nights),
      `${str(p.adults)} adulte(s), ${str(p.children)} enfant(s)`,
      formatMoney(p.total as number, String(p.currency ?? "DZD")) ?? "—",
    ];
  }
  // status_changed: {{1}} guest, {{2}} reference, {{3}} status
  return [str(p.guest_name), str(p.reference), STATUS_FR[String(p.status)] ?? str(p.status)];
}

async function sendTemplate(to: string, template: string, lang: string, params: string[]): Promise<SendResult> {
  const cfg = serverEnv.whatsapp();
  if (!cfg) return { ok: false, error: "WhatsApp Cloud API non configuré", notConfigured: true };
  const digits = whatsappDigits(to);
  if (!digits) return { ok: false, error: `Numéro destinataire invalide : ${to}` };

  const res = await fetch(`https://graph.facebook.com/${cfg.apiVersion}/${cfg.phoneNumberId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: digits,
      type: "template",
      template: {
        name: template,
        language: { code: lang },
        components: [{ type: "body", parameters: params.map((text) => ({ type: "text", text })) }],
      },
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const body = (await res.json().catch(() => ({}))) as {
    messages?: { id: string }[];
    error?: { message?: string; code?: number };
  };
  const id = body.messages?.[0]?.id;
  if (res.ok && id) return { ok: true, messageId: id };
  return { ok: false, error: `HTTP ${res.status}: ${body.error?.message ?? "réponse inattendue de l'API"}` };
}

export async function processNotifications(filter: { reservationId?: string; ids?: string[] } = {}) {
  const db = createServiceClient();
  if (!db) {
    // Without the secret key the sender cannot update the outbox; messages stay
    // "queued" and remain visible as such in the admin. Nothing is faked.
    console.warn("[whatsapp] SUPABASE_SECRET_KEY not set: notifications left queued");
    return [];
  }
  const cfg = serverEnv.whatsapp();

  let query = db
    .from("notifications")
    .select("id, audience, recipient, kind, payload, attempts")
    .in("status", ["queued", "failed"])
    .lt("attempts", 3)
    .order("created_at")
    .limit(20);
  if (filter.reservationId) query = query.eq("reservation_id", filter.reservationId);
  if (filter.ids?.length) query = query.in("id", filter.ids);
  const { data, error } = await query;
  if (error) throw error;

  const results: { id: string; status: string }[] = [];
  for (const n of (data ?? []) as NotificationRow[]) {
    // Claim the row so two workers never send the same message.
    const { data: claimed } = await db
      .from("notifications")
      .update({ status: "sending", attempts: n.attempts + 1 })
      .eq("id", n.id)
      .in("status", ["queued", "failed"])
      .select("id")
      .maybeSingle();
    if (!claimed) continue;

    const template =
      n.kind === "booking_created" ? cfg?.templateAdminNewBooking : cfg?.templateCustomerStatus;

    let result: SendResult;
    if (!cfg) {
      result = { ok: false, error: "WhatsApp Cloud API non configuré", notConfigured: true };
    } else if (!template) {
      result = { ok: false, error: `Modèle WhatsApp non configuré pour « ${n.kind} »`, notConfigured: true };
    } else if (!n.recipient) {
      result = { ok: false, error: "Aucun destinataire", notConfigured: true };
    } else {
      try {
        result = await sendTemplate(n.recipient, template, cfg.templateLang, templateParams(n));
      } catch (e) {
        result = { ok: false, error: e instanceof Error ? e.message : "Erreur réseau" };
      }
    }

    const update = result.ok
      ? { status: "sent", provider_message_id: result.messageId, sent_at: new Date().toISOString(), error: null }
      : { status: result.notConfigured ? "not_configured" : "failed", error: result.error.slice(0, 500) };
    await db.from("notifications").update(update).eq("id", n.id);
    results.push({ id: n.id, status: update.status });
  }
  return results;
}
