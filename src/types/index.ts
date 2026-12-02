import type { Quote } from '@/lib/offers';

export type BookingStatus = 'confirmed' | 'completed' | 'cancelled' | 'no_show';

export interface Service {
  id: string;
  name: string;
  description: string;
  duration_minutes: number;
  price: number;
  is_active: boolean;
  catalogue_category?: string | null;
  catalogue_photo?: string | null;
  deleted_at?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface Customer {
  history_cleared_at?: string | null;
  is_archived?: boolean;
  id: string;
  full_name: string;
  phone: string;
  created_at?: string;
  updated_at?: string;
  total_bookings?: number;
  last_visit?: string;
}

export interface TimeSlot {
  is_full_for_duration?: boolean;
  id: string;
  slot_date: string; // YYYY-MM-DD
  start_time: string; // HH:mm:ss or HH:mm
  end_time: string; // HH:mm:ss or HH:mm
  capacity: number;
  is_active: boolean;
  booked_count?: number;
  is_blocked?: boolean;
  block_reason?: string;
  is_break?: boolean;
  break_reason?: string;
  is_expired?: boolean;
}

export interface Booking {
  capacity_unit?: number | null;
  id: string;
  booking_reference: string;
  customer_id: string;
  service_id: string;
  appointment_date: string; // YYYY-MM-DD
  start_time: string; // HH:mm:ss or HH:mm
  end_time: string; // HH:mm:ss or HH:mm
  status: BookingStatus;
  cancellation_token_hash?: string;
  notes?: string;
  created_at?: string;
  updated_at?: string;
  selected_services?: Service[] | null;
  offer_pricing?: Quote | null;
  paid_at?: string | null;
  paid_amount?: number | null;
  deleted_at?: string | null;
  // Joined relation fields
  customer?: Customer;
  service?: Service;
}

export interface BlockedSlot {
  id: string;
  slot_date: string;
  start_time: string;
  end_time: string;
  reason?: string;
  created_at?: string;
}

export interface BreakTime {
  id: string;
  slot_date?: string | null; // null for recurring everyday
  start_time: string;
  end_time: string;
  reason: string;
  is_active: boolean;
  created_at?: string;
}

export interface AvailabilitySettings {
  id?: string;
  opening_time: string; // e.g. "10:00"
  closing_time: string; // e.g. "21:00"
  slot_interval_minutes: number;
  appointment_duration_minutes: number;
  default_capacity: number;
  updated_at?: string;
}

export interface AdminProfile {
  id: string;
  auth_user_id?: string;
  email: string;
  full_name: string;
  role: string;
}

export type BookingRequest = {
  full_name: string;
  phone: string;
  appointment_date: string; // YYYY-MM-DD
  start_time: string;
  end_time?: string;
  notes?: string;
  coupon?: string;
  expected_quote?: Quote;
} & ({ service_id: string; service_ids?: never } | { service_ids: string[]; service_id?: never });

export interface SlotAvailabilitySummary {
  total: number;
  booked: number;
  available: number;
  blocked: number;
}
