import type { ReservationStatus } from "@/lib/data/types";

export const STATUS_LABEL: Record<ReservationStatus, string> = {
  pending: "En attente",
  confirmed: "Confirmée",
  checked_in: "Arrivé",
  checked_out: "Parti",
  rejected: "Refusée",
  cancelled: "Annulée",
  no_show: "Non présenté",
};

/** Tailwind classes for a status chip and for calendar bars. */
export const STATUS_STYLE: Record<ReservationStatus, { chip: string; bar: string }> = {
  pending: { chip: "border-warning/50 bg-warning/10 text-warning", bar: "bg-warning/25 border-warning/70 text-ivory" },
  confirmed: { chip: "border-gold/50 bg-gold/10 text-gold-light", bar: "bg-gold/30 border-gold text-ivory" },
  checked_in: { chip: "border-success/50 bg-success/10 text-success", bar: "bg-success/30 border-success text-ivory" },
  checked_out: { chip: "border-line bg-ivory/5 text-sand", bar: "bg-ivory/10 border-ivory/30 text-sand" },
  rejected: { chip: "border-danger/40 bg-danger/10 text-danger", bar: "bg-danger/15 border-danger/50 text-sand" },
  cancelled: { chip: "border-danger/40 bg-danger/10 text-danger", bar: "bg-danger/15 border-danger/50 text-sand" },
  no_show: { chip: "border-danger/40 bg-danger/10 text-danger", bar: "bg-danger/15 border-danger/50 text-sand" },
};

/** Allowed next steps for staff, mirroring admin_set_reservation_status. */
export const NEXT_ACTIONS: Record<ReservationStatus, { to: ReservationStatus; label: string; tone: "gold" | "outline" | "danger" }[]> = {
  pending: [
    { to: "confirmed", label: "Confirmer", tone: "gold" },
    { to: "rejected", label: "Refuser", tone: "danger" },
    { to: "cancelled", label: "Annuler", tone: "outline" },
  ],
  confirmed: [
    { to: "checked_in", label: "Enregistrer l'arrivée", tone: "gold" },
    { to: "no_show", label: "Non présenté", tone: "outline" },
    { to: "cancelled", label: "Annuler", tone: "danger" },
    { to: "pending", label: "Remettre en attente", tone: "outline" },
  ],
  checked_in: [{ to: "checked_out", label: "Enregistrer le départ", tone: "gold" }],
  checked_out: [],
  rejected: [],
  cancelled: [],
  no_show: [],
};

export const PAYMENT_METHOD_LABEL: Record<string, string> = {
  cash: "Espèces",
  card: "Carte (TPE)",
  transfer: "Virement / CCP",
  other: "Autre",
};

export const EXPENSE_CATEGORIES = [
  "Ménage & blanchisserie",
  "Électricité, gaz, eau",
  "Entretien & réparations",
  "Salaires",
  "Fournitures",
  "Internet & téléphone",
  "Taxes & frais",
  "Autre",
];

export const SOURCE_LABEL: Record<string, string> = {
  website: "Site web",
  reception: "Comptoir",
};

export const ADMIN_ERRORS: Record<string, string> = {
  MKR_FORBIDDEN: "Accès refusé.",
  MKR_NOT_FOUND: "Élément introuvable.",
  MKR_INVALID_TRANSITION: "Ce changement de statut n'est pas possible.",
  MKR_INVALID_AMOUNT: "Montant invalide.",
  MKR_INVALID_DATES: "Dates invalides.",
  MKR_DATE_IN_PAST: "La date d'arrivée est dans le passé.",
  MKR_INVALID_NAME: "Nom du client invalide.",
  MKR_INVALID_PHONE: "Numéro de téléphone invalide.",
  MKR_INVALID_EMAIL: "Adresse e-mail invalide.",
  MKR_INVALID_CATEGORY: "Catégorie invalide.",
  MKR_TOO_MANY_GUESTS: "Trop de voyageurs pour cette chambre.",
  MKR_PRICE_NOT_SET: "Aucun tarif défini pour ces dates : indiquez un montant total.",
  MKR_UNAVAILABLE: "Chambre déjà occupée ou bloquée sur ces dates.",
  MKR_BLOCK_CONFLICT: "Une réservation existe déjà sur cette période.",
  MKR_MAINTENANCE: "Cette chambre est en maintenance ou désactivée.",
  MKR_ROOM_HAS_RESERVATIONS: "Cette chambre a des réservations : désactivez-la plutôt que de la supprimer.",
  MKR_ROOM_TYPE_UNAVAILABLE: "Cette chambre n’est pas réservable.",
  generic: "Une erreur est survenue. Réessayez.",
};
