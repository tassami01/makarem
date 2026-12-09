export type ReservationStatus =
  | "pending"
  | "confirmed"
  | "checked_in"
  | "checked_out"
  | "rejected"
  | "cancelled"
  | "no_show";

export interface Policy {
  title: string;
  body: string;
}

export interface MotelSettings {
  name: string;
  tagline: string | null;
  description: string | null;
  address: string | null;
  city: string | null;
  maps_url: string | null;
  phone: string | null;
  email: string | null;
  whatsapp_number: string | null;
  check_in_time: string | null;
  check_out_time: string | null;
  currency: string;
  min_nights: number;
  max_nights: number;
  booking_horizon_days: number;
  policies: Policy[];
  hero_image: string | null;
  highlights: Highlight[];
  testimonials: Testimonial[];
}

export interface Highlight {
  value: string;
  label: string;
}

export interface Testimonial {
  name: string;
  text: string;
  origin?: string;
  rating?: number;
}

export interface Amenity {
  id: string;
  label: string;
  icon: string | null;
  category: "room" | "service";
}

export interface Photo {
  id: string;
  url: string;
  alt: string | null;
  placeholder: boolean;
}

/** One bookable room, as shown on the website. */
export interface Room {
  id: string;
  slug: string;
  label: string;
  title: string;
  short_description: string | null;
  description: string | null;
  capacity: number;
  size_m2: number | null;
  beds: string | null;
  base_price: number | null;
  under_maintenance: boolean;
  category: { id: string; slug: string; name: string; description: string | null };
  photos: Photo[];
  amenities: Amenity[];
}

export interface PublicCategory {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  capacity: number;
  from_price: number | null;
  cover: Photo | null;
  rooms: number;
}

export interface RoomSearchResult {
  room_id: string;
  nights: number;
  /** null: no published price, the hotel gives it when confirming. */
  total_amount: number | null;
}

export interface PublicReservation {
  reference: string;
  status: ReservationStatus;
  check_in: string;
  check_out: string;
  nights: number;
  adults: number;
  children: number;
  guest_name: string;
  guest_phone: string;
  guest_email: string | null;
  total_amount: number | null;
  currency: string;
  nightly_prices: { date: string; price: number }[];
  customer_note: string | null;
  arrival_window?: string | null;
  created_at: string;
  room_type: { name: string; slug: string };
  room?: { label: string; title: string; slug: string };
}
