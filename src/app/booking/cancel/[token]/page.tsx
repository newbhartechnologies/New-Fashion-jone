'use client';

import SalonPhoto from '@/components/SalonPhoto';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  XCircle,
  AlertTriangle,
  Calendar,
  Clock,
  Scissors,
  CheckCircle2,
  Home,
  Loader2,
} from 'lucide-react';
import { formatTime12h } from '@/lib/timezone';

export default function CancelBookingPage() {
  const params = useParams();
  const router = useRouter();
  const token = params.token as string;

  const [bookingData, setBookingData] = useState<{
    booking_reference: string;
    customer_name: string;
    service_name: string;
    appointment_date: string;
    start_time: string;
    status: string;
  } | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [isCancelling, setIsCancelling] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchBooking() {
      try {
        const res = await fetch(`/api/bookings/cancel?token=${token}`);
        const data = await res.json();
        if (data.success && data.booking) {
          setBookingData(data.booking);
          if (data.booking.status === 'cancelled') {
            setIsSuccess(true);
          }
        } else {
          setError(data.error || 'Invalid or expired cancellation link.');
        }
      } catch (err: any) {
        setError(err.message || 'Failed to inspect appointment.');
      } finally {
        setIsLoading(false);
      }
    }
    fetchBooking();
  }, [token]);

  const handleConfirmCancel = async () => {
    try {
      setIsCancelling(true);
      setError(null);
      const res = await fetch('/api/bookings/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || 'Failed to cancel appointment.');
        return;
      }

      setIsSuccess(true);
    } catch (err: any) {
      setError(err.message || 'Error occurred while cancelling.');
    } finally {
      setIsCancelling(false);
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
    <div className="cancel-appointment flex flex-col flex-1 pb-16 px-5 pt-8">
      <div className="booking-photo-band booking-photo-single">
        <SalonPhoto photo="towels" icon={Calendar} decorative eager />
      </div>
      {/* Icon */}
      <div className="text-center">
        <div
          className={`w-14 h-14 rounded-2xl flex items-center justify-center mx-auto ${
            isSuccess ? 'bg-green-50 text-green-600' : 'bg-red-50 text-red-600'
          }`}
        >
          {isSuccess ? <CheckCircle2 className="w-8 h-8" /> : <AlertTriangle className="w-8 h-8" />}
        </div>

        <h1 className="text-xl font-black text-brand-900 mt-4">
          {isSuccess ? 'Appointment Cancelled' : 'Cancel Appointment'}
        </h1>
        <p className="text-xs text-gray-500 mt-1 max-w-xs mx-auto">
          {isSuccess
            ? 'Your slot has been released. You can book a new slot anytime.'
            : 'Please confirm if you want to cancel your salon appointment.'}
        </p>
      </div>

      {error && (
        <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-600">
          {error}
        </div>
      )}

      {/* Appointment Summary */}
      {bookingData && (
        <div className="mt-6 bg-white border border-brand-100 rounded-2xl p-5 shadow-sm space-y-3.5">
          <div className="flex items-center justify-between pb-3 border-b border-brand-50">
            <span className="text-xs text-gray-500">Booking Reference</span>
            <span className="text-xs font-bold font-mono text-brand-900">
              {bookingData.booking_reference}
            </span>
          </div>

          <div className="flex items-center justify-between pb-3 border-b border-brand-50">
            <span className="text-xs text-gray-500">Guest</span>
            <span className="text-xs font-bold text-gray-900">{bookingData.customer_name}</span>
          </div>

          <div className="flex items-center justify-between pb-3 border-b border-brand-50">
            <span className="text-xs text-gray-500 flex items-center gap-1.5">
              <Scissors className="w-3.5 h-3.5 text-brand-500" />
              Service
            </span>
            <span className="text-xs font-bold text-brand-900">{bookingData.service_name}</span>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div className="bg-brand-50/50 p-2.5 rounded-xl border border-brand-100">
              <span className="text-[10px] text-gray-500 flex items-center gap-1 mb-0.5">
                <Calendar className="w-3 h-3 text-brand-600" />
                Date
              </span>
              <span className="text-xs font-bold text-gray-900">{bookingData.appointment_date}</span>
            </div>

            <div className="bg-brand-50/50 p-2.5 rounded-xl border border-brand-100">
              <span className="text-[10px] text-gray-500 flex items-center gap-1 mb-0.5">
                <Clock className="w-3 h-3 text-brand-600" />
                Time
              </span>
              <span className="text-xs font-bold text-gray-900">
                {formatTime12h(bookingData.start_time)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Action buttons */}
      <div className="mt-6 space-y-3">
        {!isSuccess && bookingData && (
          <button
            type="button"
            onClick={handleConfirmCancel}
            disabled={isCancelling}
            className="w-full py-3.5 bg-red-600 hover:bg-red-700 active:scale-[0.98] text-white font-bold text-xs rounded-xl shadow-sm flex items-center justify-center gap-2 transition-all disabled:opacity-70"
          >
            {isCancelling ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <>
                <XCircle className="w-4 h-4" />
                <span>Confirm Cancellation</span>
              </>
            )}
          </button>
        )}

        <Link
          href="/"
          className="w-full py-3 bg-brand-50 hover:bg-brand-100 text-brand-700 font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
        >
          <Home className="w-4 h-4" />
          <span>Back to Home</span>
        </Link>
      </div>
    </div>
  );
}
