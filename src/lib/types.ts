export type ReservationStatus =
  | "pending"
  | "confirmed"
  | "in_chair"
  | "completed"
  | "cancelled"
  | "no_show";

export type ServiceCategory = "Hair" | "Beard" | "Combo" | "Treatment";

export interface Barber {
  id: string;
  name: string;
  title: string;
  bio: string;
  specialty: string;
  avatar_color: string;
  initials: string;
  rating: number;
  reviews_count: number;
  active: number;
  created_at: string;
}

export interface Service {
  id: string;
  name: string;
  category: ServiceCategory;
  description: string;
  duration_min: number;
  price_cents: number;
  popular: number;
  active: number;
}

export interface BarberSchedule {
  id: number;
  barber_id: string;
  day_of_week: number; // 0 = Sun, 1 = Mon ... 6 = Sat
  is_working: number;
  start_time: string; // HH:MM
  end_time: string; // HH:MM
  break_start: string | null;
  break_end: string | null;
}

export interface BarberTimeOff {
  id: string;
  barber_id: string;
  date: string; // YYYY-MM-DD
  start_time: string | null;
  end_time: string | null;
  reason: string;
  created_at: string;
}

export interface Reservation {
  id: string;
  booking_code: string;
  barber_id: string;
  service_id: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  notes: string;
  date: string; // YYYY-MM-DD
  start_time: string; // HH:MM
  end_time: string; // HH:MM
  price_cents: number;
  status: ReservationStatus;
  source: "online" | "walk_in";
  created_at: string;
  updated_at: string;
  // Joined fields
  barber_name?: string;
  barber_initials?: string;
  barber_color?: string;
  service_name?: string;
  service_duration?: number;
  customer_visits?: number;
}

export interface PingNotification {
  id: string;
  type: "new_reservation" | "status_change" | "schedule_update" | "reminder";
  title: string;
  message: string;
  reservation_id: string | null;
  barber_id: string | null;
  is_read: number;
  created_at: string;
  reservation?: Reservation;
}

export interface TimeSlot {
  time: string; // HH:MM
  end_time: string; // HH:MM
  available: boolean;
  barber_ids: string[]; // which barbers can take this slot
}

export interface LiveEventPayload {
  event: "ping" | "reservation_created" | "reservation_updated" | "schedule_updated" | "connected";
  notification?: PingNotification;
  reservation?: Reservation;
  barberId?: string;
  timestamp: string;
}
