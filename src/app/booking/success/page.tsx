'use client';

import { useEffect, useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import confetti from 'canvas-confetti';
import {
  CheckCircle2,
  Calendar,
  Clock,
  User,
  Phone,
  Scissors,
  Home,
  XCircle,
  AlertTriangle,
  Loader2,
  MapPin,
  Share2,
} from 'lucide-react';
import { Booking } from '@/types';
import { formatTime12h } from '@/lib/timezone';

function BookingSuccessContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const bookingRef = searchParams.get('ref');
  const cancellationToken = searchParams.get('token');

  const [booking, setBooking] = useState<Booking | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [isCancelled, setIsCancelled] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Trigger celebration confetti
  useEffect(() => {
    try {
      confetti({
        particleCount: 70,
        spread: 60,
        origin: { y: 0.6 },
        colors: ['#7029E8', '#A78BFA', '#22C55E', '#F8F7FC'],
      });
    } catch (e) {
      // Ignore if canvas is unavailable
    }
  }, []);

  // Fetch booking details
  useEffect(() => {
    async function loadBooking() {
      if (!bookingRef) {
        setIsLoading(false);
        return;
      }
      try {
        const res = await fetch(`/api/bookings/${encodeURIComponent(bookingRef)}`, {
          headers: cancellationToken ? { 'x-booking-token': cancellationToken } : {},
        });
        const data = await res.json();
        if (data.success && data.booking) {
          setBooking(data.booking);
          if (data.booking.status === 'cancelled') {
            setIsCancelled(true);
          }
        }
      } catch (err) {
        console.error('Failed to load booking', err);
      } finally {
        setIsLoading(false);
      }
    }
    loadBooking();
  }, [bookingRef, cancellationToken]);

  // Handle Cancellation
  const handleCancelBooking = async () => {
    if (!cancellationToken) {
      setCancelError('Missing cancellation token.');
      return;
    }

    try {
      setIsCancelling(true);
      setCancelError(null);
      const res = await fetch('/api/bookings/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: cancellationToken }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setCancelError(data.error || 'Failed to cancel booking.');
        return;
      }

      setIsCancelled(true);
      setShowCancelModal(false);
      if (booking) {
        setBooking({ ...booking, status: 'cancelled' });
      }
    } catch (err: any) {
      setCancelError(err.message || 'Error occurred while cancelling.');
    } finally {
      setIsCancelling(false);
    }
  };

  const handleShare = () => {
    if (navigator.share && booking) {
      navigator.share({
        title: 'New Fashion jone Salon Appointment',
        text: `My appointment at New Fashion jone is confirmed for ${booking.appointment_date} at ${formatTime12h(booking.start_time)}. Reference: ${booking.booking_reference}`,
        url: window.location.href,
      }).catch(() => {});
    } else {
      navigator.clipboard.writeText(
        `New Fashion jone Appointment: ${booking?.booking_reference} | Date: ${booking?.appointment_date} ${formatTime12h(booking?.start_time || '')}`
      );
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  if (isLoading) {
    return (
      <div className="flex-1 flex items-center justify-center py-20 text-brand-600">
        <Loader2 className="w-8 h-8 animate-spin" />
      </div>
    );
  }

  return (
    <div className="flex flex-col flex-1 pb-16 px-5 pt-8">
      {/* Success Animated Hero */}
      <div className="text-center">
        <div className="w-16 h-16 rounded-full bg-green-50 border-4 border-green-100 flex items-center justify-center mx-auto text-green-600 shadow-soft animate-bounce">
          <CheckCircle2 className="w-9 h-9 fill-green-600 text-white" />
        </div>

        <h1 className="text-2xl font-black text-brand-900 mt-4 tracking-tight">
          Congratulations!
        </h1>
        <p className="text-xs text-gray-500 mt-1 max-w-xs mx-auto">
          {isCancelled
            ? 'This appointment has been cancelled.'
            : 'Your slot has been booked successfully at New Fashion jone.'}
        </p>
      </div>

      {/* Main Ticket / Booking Card */}
      <div className="mt-6 bg-white border border-purple-100 rounded-3xl shadow-elevated overflow-hidden">
        {/* Ticket Header */}
        <div className="bg-gradient-to-r from-brand-900 to-brand-700 p-4 text-white flex items-center justify-between">
          <div>
            <span className="text-[10px] uppercase font-bold text-purple-200 tracking-wider">
              Booking Reference
            </span>
            <div className="text-lg font-black tracking-widest text-white mt-0.5 font-mono">
              {booking?.booking_reference || bookingRef || 'FZ-CONFIRMED'}
            </div>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-xs font-bold uppercase ${
              isCancelled ? 'bg-red-500/20 text-red-200 border border-red-400/40' : 'bg-green-500/20 text-green-300 border border-green-400/40'
            }`}
          >
            {isCancelled ? 'Cancelled' : 'Confirmed'}
          </span>
        </div>

        {/* Ticket Body */}
        <div className="p-5 space-y-4">
          {/* Salon Name */}
          <div className="flex items-center justify-between pb-3 border-b border-purple-50">
            <span className="text-xs text-gray-500 font-medium">Salon</span>
            <span className="text-xs font-bold text-brand-900">New Fashion jone</span>
          </div>

          {/* Customer Name */}
          <div className="flex items-center justify-between pb-3 border-b border-purple-50">
            <span className="text-xs text-gray-500 font-medium flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-brand-500" />
              Customer
            </span>
            <span className="text-xs font-bold text-gray-900">
              {booking?.customer?.full_name || 'Guest Customer'}
            </span>
          </div>

          {/* Mobile Number */}
          <div className="flex items-center justify-between pb-3 border-b border-purple-50">
            <span className="text-xs text-gray-500 font-medium flex items-center gap-1.5">
              <Phone className="w-3.5 h-3.5 text-brand-500" />
              Mobile Number
            </span>
            <span className="text-xs font-bold text-gray-900 font-mono">
              +91 {booking?.customer?.phone || '–'}
            </span>
          </div>

          {/* Selected Service */}
          <div className="flex items-center justify-between pb-3 border-b border-purple-50">
            <span className="text-xs text-gray-500 font-medium flex items-center gap-1.5">
              <Scissors className="w-3.5 h-3.5 text-brand-500" />
              Service
            </span>
            <div className="text-right">
              <span className="text-xs font-bold text-brand-900 block">
                {booking?.service?.name || 'Hair & Beard'}
              </span>
              <span className="text-[11px] font-semibold text-brand-600">
                ₹{booking?.service?.price || '250'} ({booking?.service?.duration_minutes || 30} mins)
              </span>
            </div>
          </div>

          {/* Date & Time */}
          <div className="grid grid-cols-2 gap-3 pt-1">
            <div className="bg-purple-50/70 p-3 rounded-2xl border border-purple-100">
              <span className="text-[10px] text-gray-500 font-medium flex items-center gap-1 mb-1">
                <Calendar className="w-3 h-3 text-brand-600" />
                Date
              </span>
              <span className="text-xs font-bold text-brand-900 block">
                {booking?.appointment_date || 'Today'}
              </span>
            </div>

            <div className="bg-purple-50/70 p-3 rounded-2xl border border-purple-100">
              <span className="text-[10px] text-gray-500 font-medium flex items-center gap-1 mb-1">
                <Clock className="w-3 h-3 text-brand-600" />
                Time Slot
              </span>
              <span className="text-xs font-bold text-brand-900 block">
                {formatTime12h(booking?.start_time || '')}
              </span>
            </div>
          </div>

          {/* Salon Address snippet */}
          <div className="pt-2 flex items-start gap-2 text-[11px] text-gray-500">
            <MapPin className="w-3.5 h-3.5 text-brand-600 shrink-0 mt-0.5" />
            <span>N Station Rd, Agarpara, Panihati, West Bengal ,Kolkata - 700001</span>
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="mt-6 space-y-3">
        {/* Share Button */}
        <button
          type="button"
          onClick={handleShare}
          className="w-full py-3 bg-purple-50 hover:bg-purple-100 text-brand-700 font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
        >
          <Share2 className="w-4 h-4" />
          <span>{copied ? 'Copied to Clipboard!' : 'Share / Copy Booking Info'}</span>
        </button>

        {/* Back to Home Button */}
        <Link
          href="/"
          className="w-full py-3.5 bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 shadow-soft transition-all active:scale-[0.98]"
        >
          <Home className="w-4 h-4" />
          <span>Back to Home</span>
        </Link>

        {/* Cancel Button */}
        {!isCancelled && cancellationToken && (
          <button
            type="button"
            onClick={() => setShowCancelModal(true)}
            className="w-full py-2.5 text-gray-500 hover:text-red-600 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
          >
            <XCircle className="w-4 h-4 text-gray-400" />
            <span>Cancel Your Booking</span>
          </button>
        )}
      </div>

      {/* CONFIRMATION MODAL FOR CANCELLATION */}
      {showCancelModal && (
        <div className="fixed inset-0 z-50 bg-brand-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full space-y-4 shadow-elevated">
            <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="text-center">
              <h3 className="text-base font-bold text-gray-900">Cancel Appointment?</h3>
              <p className="text-xs text-gray-500 mt-1">
                Are you sure you want to cancel your slot for{' '}
                <strong className="text-gray-700">{booking?.appointment_date}</strong> at{' '}
                <strong className="text-gray-700">{formatTime12h(booking?.start_time || '')}</strong>?
                This slot will be released for other customers.
              </p>
            </div>

            {cancelError && (
              <p className="text-xs text-red-500 font-medium text-center">{cancelError}</p>
            )}

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowCancelModal(false)}
                disabled={isCancelling}
                className="py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs rounded-xl transition-all"
              >
                Keep Booking
              </button>
              <button
                type="button"
                onClick={handleCancelBooking}
                disabled={isCancelling}
                className="py-3 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-xl shadow-sm transition-all flex items-center justify-center gap-1.5"
              >
                {isCancelling ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <span>Yes, Cancel</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function BookingSuccessPage() {
  return (
    <Suspense
      fallback={
        <div className="flex-1 flex items-center justify-center py-20 text-brand-600">
          <Loader2 className="w-8 h-8 animate-spin" />
        </div>
      }
    >
      <BookingSuccessContent />
    </Suspense>
  );
}
