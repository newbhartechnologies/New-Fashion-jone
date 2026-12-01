'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Search,
  Phone,
  Calendar,
  Clock,
  Scissors,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Eye,
  Filter,
  User,
  Loader2,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { Booking, BookingStatus } from '@/types';
import { formatTime12h, getTwoAllowedDays } from '@/lib/timezone';

const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });

function getBookingDates(now = new Date()) {
  const { today, tomorrow } = getTwoAllowedDays(now);
  return { today: today.dateISO, tomorrow: tomorrow.dateISO };
}

export default function AdminBookingsPage() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState<'today' | 'tomorrow' | 'history'>('today');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [isLoading, setIsLoading] = useState(true);
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [draftStatus, setDraftStatus] = useState<BookingStatus | null>(null);
  const [isUpdating, setIsUpdating] = useState<string | null>(null);
  const [bookingDates, setBookingDates] = useState(() => getBookingDates());

  const loadBookings = async () => {
    try {
      setIsLoading(true);
      const res = await fetch('/api/bookings');
      const data = await res.json();

      if (data.success) {
        setBookings(data.bookings || []);
      }
    } catch (e) {
      console.error('Failed to load bookings', e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadBookings();
    let midnightTimer: ReturnType<typeof setTimeout>;
    const refreshBookingDays = () => {
      clearTimeout(midnightTimer);
      const now = new Date();
      const dates = getBookingDates(now);
      setBookingDates(dates);
      setSelectedBooking((booking) => booking && booking.appointment_date >= dates.today ? booking : null);
      const midnight = Date.parse(`${dates.tomorrow}T00:00:00+05:30`);
      midnightTimer = setTimeout(() => {
        refreshBookingDays();
        loadBookings();
      }, midnight - now.getTime());
    };
    refreshBookingDays();
    window.addEventListener('focus', refreshBookingDays);
    return () => {
      clearTimeout(midnightTimer);
      window.removeEventListener('focus', refreshBookingDays);
    };
  }, []);

  const handleUpdateStatus = async (bookingId: string, status: BookingStatus) => {
    if (status === 'completed') {
      const amount = selectedBooking?.service?.price;
      if (amount === undefined || !confirm(`Complete this appointment and confirm payment of ${rupees.format(amount)}?`)) return;
    }
    try {
      setIsUpdating(bookingId);
      const res = await fetch(`/api/bookings/${bookingId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, paymentConfirmed: status === 'completed' }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);
      await loadBookings();
      if (selectedBooking && selectedBooking.id === bookingId) {
        setSelectedBooking(data.booking);
        setDraftStatus(null);
      }
    } catch (e) {
      console.error('Update failed', e);
      alert('Could not update the appointment. Please refresh and try again.');
    } finally {
      setIsUpdating(null);
    }
  };

  const handleDelete = async (booking: Booking) => {
    if (!confirm(`Delete booking ${booking.booking_reference} from the admin list?`)) return;
    try {
      setIsUpdating(booking.id);
      const res = await fetch(`/api/bookings/${booking.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed');
      setBookings((current) => current.filter((item) => item.id !== booking.id));
      setSelectedBooking((current) => current?.id === booking.id ? null : current);
    } catch (error) {
      console.error('Failed to delete booking', error);
      alert('Could not delete the booking. Please try again.');
    } finally {
      setIsUpdating(null);
    }
  };

  // Filter bookings
  const filteredBookings = bookings.filter((b) => {
    // 1. Date filter
    const date = dateFilter === 'tomorrow' ? bookingDates.tomorrow : bookingDates.today;
    if (b.appointment_date !== date) return false;
    if (dateFilter === 'history' && b.status === 'confirmed') return false;

    // 2. Status filter
    if (statusFilter !== 'all' && b.status !== statusFilter) return false;

    // 3. Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchRef = b.booking_reference.toLowerCase().includes(q);
      const matchName = b.customer?.full_name.toLowerCase().includes(q);
      const matchPhone = b.customer?.phone.includes(q);
      const matchService = b.service?.name.toLowerCase().includes(q);
      return matchRef || matchName || matchPhone || matchService;
    }

    return true;
  }).sort((a, b) => Number(b.status === 'confirmed') - Number(a.status === 'confirmed'));

  const statusBadge = (status: BookingStatus) => {
    const config = {
      confirmed: 'bg-green-50 text-green-700 border-green-200',
      completed: 'bg-blue-50 text-blue-700 border-blue-200',
      cancelled: 'bg-emerald-50 text-emerald-800 border-emerald-300',
      no_show: 'bg-gray-100 text-gray-700 border-gray-300',
    };
    return (
      <span
        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
          config[status] || 'bg-gray-100 text-gray-600'
        }`}
      >
        {status.replace('_', ' ')}
      </span>
    );
  };

  return (
    <div className="flex flex-col flex-1 pb-10">
      {/* Top Header */}
      <header className="px-5 pt-6 pb-4 bg-white border-b border-brand-100 sticky top-0 z-30 flex items-center justify-between">
        <div>
          <h1 className="text-lg font-black text-brand-900 leading-tight">All Bookings</h1>
          <p className="text-xs text-gray-500">Live Customer Queue</p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/book" className="rounded-full bg-brand-50 px-3 py-2 text-xs font-semibold text-brand-700 hover:bg-brand-100">
            New booking
          </Link>
          <button
            onClick={loadBookings}
            aria-label="Refresh bookings"
            className="w-8 h-8 rounded-full bg-brand-50 text-brand-700 flex items-center justify-center hover:bg-brand-100 transition-all"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </header>

      <div className="px-5 pt-4 space-y-4">
        {/* Search Bar */}
        <div className="relative">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
            <Search className="w-4 h-4" />
          </div>
          <input
            type="text"
            placeholder="Search by customer name, phone, or reference..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2.5 bg-white border border-brand-200/80 rounded-2xl text-xs text-gray-900 placeholder-gray-400 focus:outline-none focus:border-brand-600 shadow-sm"
          />
        </div>

        {/* Date Filter Pills */}
        <div className="grid grid-cols-3 gap-1.5 bg-brand-100/50 p-1 rounded-xl text-xs font-bold text-center">
          <button
            onClick={() => setDateFilter('today')}
            className={`py-1.5 rounded-lg transition-all ${
              dateFilter === 'today' ? 'bg-brand-600 text-white shadow-sm' : 'text-gray-600'
            }`}
          >
            Today
          </button>
          <button
            onClick={() => setDateFilter('tomorrow')}
            className={`py-1.5 rounded-lg transition-all ${
              dateFilter === 'tomorrow' ? 'bg-brand-600 text-white shadow-sm' : 'text-gray-600'
            }`}
          >
            Tomorrow
          </button>
          <button
            onClick={() => {
              setDateFilter('history');
              setStatusFilter('all');
            }}
            className={`py-1.5 rounded-lg transition-all ${
              dateFilter === 'history' ? 'bg-brand-600 text-white shadow-sm' : 'text-gray-600'
            }`}
          >
            History
          </button>
        </div>

        {/* Status Filter Scroll */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
          {['all', 'confirmed', 'completed', 'cancelled', 'no_show'].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1 rounded-full font-semibold shrink-0 transition-all text-[11px] ${
                statusFilter === st
                  ? 'bg-brand-900 text-white'
                  : 'bg-white border border-brand-100 text-gray-600 hover:border-brand-200'
              }`}
            >
              {st === 'all' ? 'All Status' : st.replace('_', ' ').toUpperCase()}
            </button>
          ))}
        </div>

        {/* Bookings List */}
        {isLoading ? (
          <div className="py-16 flex items-center justify-center text-brand-600">
            <Loader2 className="w-6 h-6 animate-spin" />
          </div>
        ) : filteredBookings.length === 0 ? (
          <div className="bg-white border border-brand-100 rounded-2xl p-8 text-center text-xs text-gray-500 shadow-sm">
            {dateFilter === 'history' && statusFilter === 'all' && !searchQuery.trim()
              ? 'No completed, cancelled, or no-show bookings today.'
              : 'No bookings found matching your search or filters.'}
          </div>
        ) : (
          <div className="grid gap-3 lg:grid-cols-2">
            {filteredBookings.map((booking) => {
              const isItemUpdating = isUpdating === booking.id;
              return (
                <div
                  key={booking.id}
                  className="bg-white border border-brand-100 rounded-2xl p-4 shadow-sm space-y-3 hover:border-brand-200 transition-all"
                >
                  {/* Top: Reference & Status */}
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-xs text-brand-700 bg-brand-50 px-2 py-0.5 rounded-md">
                      {booking.booking_reference}
                    </span>
                    {statusBadge(booking.status)}
                  </div>

                  {/* Customer Info */}
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="font-bold text-sm text-brand-900">
                        {booking.customer?.full_name}
                      </h3>
                      {booking.status !== 'cancelled' && booking.customer?.phone && <div className="text-xs text-gray-500 font-mono mt-0.5">
                        +91 {booking.customer?.phone}
                      </div>}
                      <div className="flex items-center gap-2 mt-1.5 text-xs text-gray-600 font-medium">
                        <span className="flex items-center gap-1">
                          <Scissors className="w-3.5 h-3.5 text-brand-500" />
                          {booking.service?.name}
                        </span>
                        <span>•</span>
                        <span className="text-brand-700 font-bold">₹{booking.service?.price}</span>
                      </div>
                    </div>

                    <div className="text-right bg-brand-50/70 p-2 rounded-xl border border-brand-100">
                      <div className="text-xs font-black text-brand-900 flex items-center gap-1 justify-end">
                        <Clock className="w-3.5 h-3.5 text-brand-600" />
                        {formatTime12h(booking.start_time)}
                      </div>
                      <div className="text-[10px] text-gray-500 font-semibold mt-0.5">
                        {booking.appointment_date}
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="pt-2 border-t border-brand-50 flex flex-wrap items-center gap-2">
                    {/* Direct Call Button */}
                    {booking.status !== 'cancelled' && booking.status !== 'completed' && booking.customer?.phone && <a
                      href={`tel:+91${booking.customer?.phone || ''}`}
                      className="flex-1 py-2 px-3 bg-green-50 hover:bg-green-100 active:scale-95 text-green-700 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-all"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>Call Customer</span>
                    </a>}

                    {/* View Details */}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedBooking(booking);
                        setDraftStatus(null);
                      }}
                      className="py-2 px-3 bg-brand-50 hover:bg-brand-100 text-brand-700 font-bold text-xs rounded-xl flex items-center justify-center gap-1 transition-all active:scale-95"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Details</span>
                    </button>
                    <button
                      type="button"
                      disabled={isUpdating !== null}
                      onClick={() => handleDelete(booking)}
                      className="py-2 px-3 bg-red-50 hover:bg-red-100 text-red-700 font-bold text-xs rounded-xl flex items-center justify-center gap-1 disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* BOOKING DETAILS MODAL / BOTTOM SHEET */}
      {selectedBooking && (
        <div className="fixed inset-0 z-50 bg-brand-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-3 animate-fadeIn">
          <div className="admin-dialog-panel w-full max-w-lg space-y-4 rounded-2xl bg-white p-5 shadow-elevated sm:p-6">
            <div className="flex items-center justify-between pb-2 border-b border-brand-50">
              <div>
                <span className="text-[10px] uppercase font-bold text-gray-400">Booking Details</span>
                <h3 className="font-mono font-black text-base text-brand-900">
                  {selectedBooking.booking_reference}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBooking(null)}
                className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-gray-500"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="bg-brand-50/50 p-3 rounded-2xl border border-brand-100 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-gray-500">Customer Name</span>
                  <span className="font-bold text-gray-900">{selectedBooking.customer?.full_name}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-gray-500">Mobile Number</span>
                  {selectedBooking.status === 'cancelled' || !selectedBooking.customer?.phone ? (
                    <span className="text-gray-500">—</span>
                  ) : selectedBooking.status === 'completed' ? (
                    <span className="font-bold text-brand-700 font-mono">+91 {selectedBooking.customer.phone}</span>
                  ) : (
                    <a
                      href={`tel:+91${selectedBooking.customer.phone}`}
                      className="font-bold text-brand-700 font-mono hover:underline"
                    >
                      +91 {selectedBooking.customer.phone}
                    </a>
                  )}
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-gray-500">Service</span>
                  <span className="font-bold text-gray-900">{selectedBooking.service?.name}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-gray-500">Price & Duration</span>
                  <span className="font-bold text-brand-900">
                    ₹{selectedBooking.service?.price} ({selectedBooking.service?.duration_minutes} mins)
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-gray-500">Scheduled Date</span>
                  <span className="font-bold text-gray-900">{selectedBooking.appointment_date}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-gray-500">Time Window</span>
                  <span className="font-bold text-gray-900">
                    {formatTime12h(selectedBooking.start_time)} – {formatTime12h(selectedBooking.end_time)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-gray-500">Status</span>
                  {statusBadge(selectedBooking.status)}
                </div>
              </div>

              {selectedBooking.notes && (
                <div className="p-3 bg-gray-50 rounded-xl border border-gray-200">
                  <span className="font-semibold text-gray-700 block mb-0.5">Customer Notes:</span>
                  <p className="text-gray-600">{selectedBooking.notes}</p>
                </div>
              )}

              {/* Status Update Actions */}
              <div className="pt-2 space-y-2">
                <span className="font-bold text-gray-700 block">Change Status:</span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    aria-pressed={draftStatus === 'confirmed'}
                    onClick={() => setDraftStatus('confirmed')}
                    className="py-2.5 px-3 bg-green-50 hover:bg-green-100 text-green-700 font-bold rounded-xl border border-green-200 flex items-center justify-center gap-1 active:scale-95"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Confirm</span>
                  </button>

                  <button
                    type="button"
                    disabled={isUpdating === selectedBooking.id || !['confirmed', 'completed'].includes(selectedBooking.status)}
                    aria-pressed={draftStatus === 'completed'}
                    onClick={() => setDraftStatus('completed')}
                    className="py-2.5 px-3 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-xl border border-blue-200 flex items-center justify-center gap-1 active:scale-95"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Completed</span>
                  </button>

                  <button
                    type="button"
                    aria-pressed={draftStatus === 'cancelled'}
                    onClick={() => setDraftStatus('cancelled')}
                    className="py-2.5 px-3 bg-red-50 hover:bg-red-100 text-red-700 font-bold rounded-xl border border-red-200 flex items-center justify-center gap-1 active:scale-95"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Cancel</span>
                  </button>

                  <button
                    type="button"
                    aria-pressed={draftStatus === 'no_show'}
                    onClick={() => setDraftStatus('no_show')}
                    className="py-2.5 px-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-xl border border-gray-300 flex items-center justify-center gap-1 active:scale-95"
                  >
                    <AlertCircle className="w-3.5 h-3.5" />
                    <span>No Show</span>
                  </button>
                </div>
                {draftStatus && <div className="flex items-center gap-2 text-gray-600">
                  Selected status {statusBadge(draftStatus)}
                </div>}
                <button
                  type="button"
                  disabled={!draftStatus || isUpdating !== null}
                  onClick={() => draftStatus && handleUpdateStatus(selectedBooking.id, draftStatus)}
                  className="w-full py-3 bg-brand-600 hover:bg-brand-700 text-white font-bold rounded-xl disabled:opacity-50"
                >
                  Save
                </button>
              </div>

              {/* Call customer directly */}
              {selectedBooking.status !== 'cancelled' && selectedBooking.status !== 'completed' && selectedBooking.customer?.phone && <a
                href={`tel:+91${selectedBooking.customer?.phone}`}
                className="w-full py-3 bg-green-600 hover:bg-green-700 active:scale-95 text-white font-bold rounded-xl flex items-center justify-center gap-2 shadow-soft mt-2"
              >
                <Phone className="w-4 h-4" />
                <span>Call Customer (+91 {selectedBooking.customer?.phone})</span>
              </a>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
