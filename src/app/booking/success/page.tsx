'use client';

import { useEffect, useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import '../../../styles.css';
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
        colors: ['#8DB9F0', '#E9E8F8', '#F5B69E'],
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
      <div className="booking-shell flex flex-1 items-center justify-center py-20 text-[color:var(--booking-primary)]">
        <Loader2 className="w-8 h-8 animate-spin" />
      </div>
    );
  }

  return (
    <div className="booking-shell confirmation-page flex flex-1 flex-col">
      {/* Success Animated Hero */}
      <div className="confirmation-hero booking-enter text-center">
        <div className="confirmation-seal">
          <CheckCircle2 className="h-8 w-8" />
        </div>

        <h1 className="booking-title mt-4">
          Congratulations!
        </h1>
        <p className="mt-2 max-w-sm mx-auto text-sm leading-relaxed text-[color:var(--booking-muted-foreground)]">
          {isCancelled
            ? 'This appointment has been cancelled.'
            : 'Your slot has been booked successfully at New Fashion jone.'}
        </p>
      </div>

      {/* Main Ticket / Booking Card */}
      <div className="confirmation-ticket">
        {/* Ticket Header */}
        <div className="confirmation-reference">
          <div>
            <span className="booking-label">
              Booking Reference
            </span>
            <div className="confirmation-code">
              {booking?.booking_reference || bookingRef || 'FZ-CONFIRMED'}
            </div>
          </div>
          <span
            className="confirmation-status booking-label"
            data-cancelled={isCancelled}
          >
            {isCancelled ? 'Cancelled' : 'Confirmed'}
          </span>
        </div>

        {/* Ticket Body */}
        <div className="confirmation-details">
          {/* Salon Name */}
          <div className="confirmation-row">
            <span className="booking-label">Salon</span>
            <span className="text-sm font-bold text-[color:var(--booking-foreground)]">New Fashion jone</span>
          </div>

          {/* Customer Name */}
          <div className="confirmation-row">
            <span className="booking-label flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-[color:var(--booking-primary)]" />
              Customer
            </span>
            <span className="text-sm font-bold text-[color:var(--booking-foreground)]">
              {booking?.customer?.full_name || 'Guest Customer'}
            </span>
          </div>

          {/* Mobile Number */}
          <div className="confirmation-row">
            <span className="booking-label flex items-center gap-1.5">
              <Phone className="w-3.5 h-3.5 text-[color:var(--booking-primary)]" />
              Mobile Number
            </span>
            <span className="text-sm font-bold text-[color:var(--booking-foreground)] font-mono">
              +91 {booking?.customer?.phone || '–'}
            </span>
          </div>

          {/* Selected Service */}
          <div className="confirmation-row">
            <span className="booking-label flex items-center gap-1.5">
              <Scissors className="w-3.5 h-3.5 text-[color:var(--booking-primary)]" />
              Service
            </span>
            <div className="text-right">
              <span className="text-sm font-bold text-[color:var(--booking-foreground)] block">
                {booking?.service?.name || 'Hair & Beard'}
              </span>
              <span className="text-sm font-semibold text-[color:var(--booking-primary)]">
                ₹{booking?.service?.price || '250'} ({booking?.service?.duration_minutes || 30} mins)
              </span>
            </div>
          </div>

          {/* Date & Time */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="confirmation-when min-w-0 rounded-xl border border-[color:var(--booking-border)] bg-[var(--booking-muted)] p-2.5 sm:p-4">
              <span className="booking-label flex items-center gap-1 mb-1">
                <Calendar className="w-3 h-3 text-[color:var(--booking-primary)]" />
                Date
              </span>
              <span className="text-sm font-bold text-[color:var(--booking-foreground)] block">
                {booking?.appointment_date || 'Today'}
              </span>
            </div>

            <div className="confirmation-when min-w-0 rounded-xl border border-[color:var(--booking-border)] bg-[var(--booking-muted)] p-2.5 sm:p-4">
              <span className="booking-label flex items-center gap-1 mb-1">
                <Clock className="w-3 h-3 text-[color:var(--booking-primary)]" />
                Time Slot
              </span>
              <span className="text-sm font-bold text-[color:var(--booking-foreground)] block">
                {formatTime12h(booking?.start_time || '')}
              </span>
            </div>
          </div>

          {/* Salon Address snippet */}
          <div className="flex items-start gap-2 text-xs leading-relaxed text-[color:var(--booking-muted-foreground)]">
            <MapPin className="w-3.5 h-3.5 text-[color:var(--booking-primary)] shrink-0 mt-0.5" />
            <span>N Station Rd, Agarpara, Panihati, West Bengal ,Kolkata - 700109</span>
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="confirmation-actions">
        {/* Share Button */}
        <button
          type="button"
          onClick={handleShare}
          className="booking-action booking-secondary"
        >
          <Share2 className="w-4 h-4" />
          <span>{copied ? 'Copied to Clipboard!' : 'Share / Copy Booking Info'}</span>
        </button>

        {/* Back to Home Button */}
        <Link
          href="/"
          className="booking-action booking-primary"
        >
          <Home className="w-4 h-4" />
          <span>Back to Home</span>
        </Link>

        {/* Cancel Button */}
        {!isCancelled && cancellationToken && (
          <button
            type="button"
            onClick={() => setShowCancelModal(true)}
            className="booking-action booking-danger"
          >
            <XCircle className="w-4 h-4" />
            <span>Cancel Your Booking</span>
          </button>
        )}
      </div>

      {/* CONFIRMATION MODAL FOR CANCELLATION */}
      {showCancelModal && (
        <div className="fixed inset-0 z-50 booking-overlay backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
          <div className="booking-panel booking-enter max-h-[90vh] overflow-y-auto max-w-sm w-full space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[var(--booking-danger-surface)] text-[color:var(--booking-destructive)] flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="text-center">
              <h3 className="text-base font-bold text-[color:var(--booking-foreground)]">Cancel Appointment?</h3>
              <p className="text-xs text-[color:var(--booking-muted-foreground)] mt-1">
                Are you sure you want to cancel your slot for{' '}
                <strong className="text-[color:var(--booking-foreground)]">{booking?.appointment_date}</strong> at{' '}
                <strong className="text-[color:var(--booking-foreground)]">{formatTime12h(booking?.start_time || '')}</strong>?
                This slot will be released for other customers.
              </p>
            </div>

            {cancelError && (
              <p className="text-xs text-[color:var(--booking-destructive)] font-medium text-center">{cancelError}</p>
            )}

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowCancelModal(false)}
                disabled={isCancelling}
                className="booking-action booking-secondary"
              >
                Keep Booking
              </button>
              <button
                type="button"
                onClick={handleCancelBooking}
                disabled={isCancelling}
                className="booking-action booking-danger"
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
        <div className="booking-shell flex flex-1 items-center justify-center py-20 text-[color:var(--booking-primary)]">
          <Loader2 className="w-8 h-8 animate-spin" />
        </div>
      }
    >
      <BookingSuccessContent />
    </Suspense>
  );
}
