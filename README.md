# MAKAREM — plateforme de réservation

Site de réservation et (bientôt) espace de gestion du motel MAKAREM, Bouzaréah (Alger).

- **Stack** : Next.js 16 (App Router, Cache Components) · TypeScript · Tailwind CSS 4 · Supabase (Postgres, Auth, Storage) · Vercel
- **Langue** : français (par défaut, `/fr`). Architecture prête pour l'arabe (RTL) : textes dans `src/lib/i18n/dictionaries`, propriétés CSS logiques (`ms-`, `pe-`, `start-`…).

## Démarrer

```bash
cp .env.example .env.local   # puis remplir les valeurs
npm install
npm run dev                  # http://localhost:3000
npm test                     # tests unitaires
npm run typecheck && npm run lint
```

## Moteur de réservation

Toute la logique critique est dans la base (`supabase/migrations`) :

| Élément | Où |
| --- | --- |
| Prix par nuit (tarif de base + règles saisonnières / jours de semaine) | `nightly_price`, `quote_stay` |
| Règles de séjour (dates passées, durée min/max, horizon) | `assert_valid_stay` |
| Disponibilité | `search_availability`, `public_unavailable_nights` |
| Création atomique d'une réservation | `create_reservation` |
| Anti double réservation | contrainte d'exclusion `reservations_no_overlap` (une chambre ne peut pas avoir deux séjours actifs qui se chevauchent) |
| Gestion (statuts, modifications, blocages, statistiques) | fonctions `admin_*` (réservées aux administrateurs) |

Le client choisit un **type de chambre** ; la base attribue une **chambre physique** libre. Le prix est toujours recalculé côté base : si le prix affiché a changé, la réservation est refusée avec `MKR_PRICE_CHANGED`.

Le site public utilise uniquement la **clé publishable** ; la sécurité repose sur Row Level Security et sur la validation dans les fonctions. La **clé secrète** n'est utilisée que par l'envoi WhatsApp.

## WhatsApp

- Le bouton « Nous écrire sur WhatsApp » (lien `wa.me`) apparaît dès qu'un numéro est saisi dans les paramètres.
- Les notifications automatiques passent par l'API WhatsApp Business Cloud (Meta). Chaque message est enregistré dans `notifications` avec son vrai statut : `not_configured`, `queued`, `sent` (uniquement si Meta renvoie un identifiant) ou `failed`.
- À configurer : `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, et deux modèles approuvés :
  - `WHATSAPP_TEMPLATE_ADMIN_NEW_BOOKING` — 9 variables : référence, client, téléphone, chambre, arrivée, départ, nuits, voyageurs, total.
  - `WHATSAPP_TEMPLATE_CUSTOMER_STATUS` — 3 variables : client, référence, statut.

## Contenu provisoire

Aucun prix, service ou règle n'est inventé : tant qu'une information n'est pas saisie, le site affiche un état « bientôt disponible ». Les photos provisoires sont définies dans `src/lib/placeholders.ts` et marquées « Contenu provisoire ».
