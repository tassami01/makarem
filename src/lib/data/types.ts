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

export interface RoomType {
  id: string;
  slug: string;
  name: string;
  short_description: string | null;
  description: string | null;
  capacity_adults: number;
  capacity_children: number;
  beds: string | null;
  size_m2: number | null;
  base_price: number | null;
  photos: Photo[];
  amenities: Amenity[];
}

export interface AvailabilityResult {
  room_type_id: string;
  slug: string;
  name: string;
  nights: number;
  available_rooms: number;
  total_amount: number | null;
  priced: boolean;
  fits_guests: boolean;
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
  total_amount: number;
  currency: string;
  nightly_prices: { date: string; price: number }[];
  customer_note: string | null;
  arrival_window?: string | null;
  created_at: string;
  room_type: { name: string; slug: string };
}
