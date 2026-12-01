'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import {
  Calendar,
  Phone,
  CheckCircle2,
  XCircle,
  Clock,
  Scissors,
  ChevronRight,
  TrendingUp,
  RefreshCw,
  Sparkles,
  AlertCircle,
  Loader2,
  CalendarCheck,
  IndianRupee,
} from 'lucide-react';
import { Booking } from '@/types';
import { formatDateISO, formatTime12h, getTwoAllowedDays } from '@/lib/timezone';
import { displayDay } from '@/lib/closure-dates';

const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });

export default function AdminDashboardPage() {
  const [analytics, setAnalytics] = useState<any>(null);
  const [todayBookings, setTodayBookings] = useState<Booking[]>([]);
  const [tomorrowBookings, setTomorrowBookings] = useState<Booking[]>([]);
  const [activeTab, setActiveTab] = useState<'today' | 'tomorrow' | 'all'>('today');
  const [isLoading, setIsLoading] = useState(true);
  const [isUpdating, setIsUpdating] = useState<string | null>(null);
  const [incomeDay, setIncomeDay] = useState(() => formatDateISO(new Date()));
  const [isClearingIncome, setIsClearingIncome] = useState(false);
  const latestLoad = useRef(0);

  const loadData = async () => {
    const request = ++latestLoad.current;
    const now = new Date();
    const { today, tomorrow } = getTwoAllowedDays(now);
    setIncomeDay(today.dateISO);
    try {
      setIsLoading(true);
      const [stats, bookings] = await Promise.allSettled([
        fetch('/api/analytics').then((res) => res.json()),
        fetch('/api/bookings').then((res) => res.json()),
      ]);
      if (request !== latestLoad.current) return;

      if (stats.status === 'fulfilled' && stats.value.success) {
        setAnalytics(stats.value.analytics);
      }

      if (bookings.status === 'fulfilled' && bookings.value.success) {
        const all: Booking[] = bookings.value.bookings || [];
        setTodayBookings(all.filter((b) => b.appointment_date === today.dateISO));
        setTomorrowBookings(all.filter((b) => b.appointment_date === tomorrow.dateISO));
      }
    } catch (err) {
      console.error('Failed to load admin data', err);
    } finally {
      if (request === latestLoad.current) setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // Auto-refresh every 30 seconds for real-time synchronization
    const timer = setInterval(loadData, 30000);
    let midnightTimer: ReturnType<typeof setTimeout>;
    const scheduleMidnightRefresh = () => {
      const now = new Date();
      const { tomorrow } = getTwoAllowedDays(now);
      const midnight = Date.parse(`${tomorrow.dateISO}T00:00:00+05:30`);
      midnightTimer = setTimeout(() => {
        loadData();
        scheduleMidnightRefresh();
      }, midnight - now.getTime());
    };
    scheduleMidnightRefresh();
    window.addEventListener('focus', loadData);
    return () => {
      clearInterval(timer);
      clearTimeout(midnightTimer);
      window.removeEventListener('focus', loadData);
      latestLoad.current++;
    };
  }, []);

  const handleClearIncome = async () => {
    if (!confirm('Clear Today’s Income for all admins? New payments will count from this point.')) return;
    setIsClearingIncome(true);
    try {
      const response = await fetch('/api/analytics', { method: 'POST' });
      if (!response.ok) throw new Error('Income reset failed');
      await loadData();
    } catch (error) {
      console.error('Failed to clear income', error);
      alert('Could not clear Today’s Income. Please try again.');
    } finally {
      setIsClearingIncome(false);
    }
  };

  const handleUpdateStatus = async (bookingId: string, status: 'completed' | 'cancelled') => {
    try {
      setIsUpdating(bookingId);
      const res = await fetch(`/api/bookings/${bookingId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, paymentConfirmed: status === 'completed' }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);
      await loadData();
    } catch (err) {
      console.error('Failed to update status', err);
      alert('Could not update the appointment. Please refresh and try again.');
    } finally {
      setIsUpdating(null);
    }
  };

  const displayedList = [...(
    activeTab === 'today'
      ? todayBookings
      : activeTab === 'tomorrow'
      ? tomorrowBookings
      : [...todayBookings, ...tomorrowBookings]
  )].sort((a, b) => Number(b.status === 'confirmed') - Number(a.status === 'confirmed'));

  return (
    <div className="flex flex-col flex-1 pb-6">
      {/* Top Mobile Bar */}
      <header className="admin-dashboard-header px-5 py-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <div className="flex items-center gap-1.5 text-brand-200 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Store Admin</span>
            </div>
            <h1 className="text-xl font-black tracking-tight text-white">New Fashion jone</h1>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={loadData}
              disabled={isLoading}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 active:scale-95 flex items-center justify-center text-white transition-all"
              aria-label="Refresh Data"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
            <div className="w-8 h-8 rounded-full bg-brand-200 text-brand-900 font-bold text-xs flex items-center justify-center">
              FZ
            </div>
          </div>
        </div>

        {/* Current Date Banner */}
        <div className="bg-white/10 backdrop-blur-md rounded-2xl px-4 py-2.5 flex items-center justify-between text-xs text-brand-100">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-brand-200" />
            <span>Today: {analytics?.todayISO || 'Live'} (Asia/Kolkata)</span>
          </div>
          <span className="font-semibold text-green-300 flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
            Live Sync
          </span>
        </div>
      </header>

      {/* Main Container */}
      <div className="admin-dashboard-content space-y-6 px-5 pt-5">
        {analytics?.salonStatus && <section className="space-y-2 rounded-2xl border border-brand-100 bg-white p-4 text-xs shadow-sm">
          <h2 className="flex items-center gap-2 text-sm font-black text-brand-900">
            <span className={'size-2.5 rounded-full ' + (analytics.salonStatus.open ? 'bg-green-600' : 'bg-red-600')} />
            Salon {analytics.salonStatus.open ? 'Open' : 'Closed'}
          </h2>
          <p>Upcoming closure <strong>{displayDay(analytics.salonStatus.nextClosure)}</strong></p>
          <p>Next opening <strong>{displayDay(analytics.salonStatus.nextOpening)}</strong></p>
          <div className="grid grid-cols-2 gap-2 border-t border-brand-100 pt-2">
            <p>Total Bookings <strong className="block text-base">{analytics.totalBookings}</strong></p>
            <p>Total Income <strong className="block text-base">{analytics.totalIncome == null ? 'Unavailable' : rupees.format(analytics.totalIncome)}</strong></p>
          </div>
        </section>}
        {/* 2-Column Compact Analytics Grid */}
        <section className="admin-metrics grid grid-cols-2 gap-3 lg:grid-cols-4">
          {/* Today's Bookings */}
          <div className="bg-white border border-brand-100 rounded-2xl p-4 shadow-sm">
            <div className="flex items-center justify-between text-gray-500 mb-1">
              <span className="text-[11px] font-semibold">Today&apos;s Bookings</span>
              <div className="w-6 h-6 rounded-lg bg-brand-50 text-brand-600 flex items-center justify-center">
                <Calendar className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="text-2xl font-black text-brand-900">
              {analytics?.todayCount ?? 0}
            </div>
            <span className="text-[10px] text-brand-600 font-medium">Active queue</span>
          </div>

          {/* Tomorrow's Bookings */}
          <div className="bg-white border border-brand-100 rounded-2xl p-4 shadow-sm">
            <div className="flex items-center justify-between text-gray-500 mb-1">
              <span className="text-[11px] font-semibold">Tomorrow&apos;s Bookings</span>
              <div className="w-6 h-6 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                <CalendarCheck className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="text-2xl font-black text-blue-900">
              {analytics?.tomorrowCount ?? 0}
            </div>
            <span className="text-[10px] text-blue-600 font-medium">Pre-booked</span>
          </div>

          {/* Completed Bookings */}
          <div className="bg-white border border-brand-100 rounded-2xl p-4 shadow-sm">
            <div className="flex items-center justify-between text-gray-500 mb-1">
              <span className="text-[11px] font-semibold">Completed</span>
              <div className="w-6 h-6 rounded-lg bg-green-50 text-green-600 flex items-center justify-center">
                <CheckCircle2 className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="text-2xl font-black text-green-700">
              {analytics?.completedCount ?? 0}
            </div>
            <span className="text-[10px] text-green-600 font-medium">Satisfied guests</span>
          </div>

          {/* Cancelled Bookings */}
          <div className="bg-white border border-brand-100 rounded-2xl p-4 shadow-sm">
            <div className="flex items-center justify-between text-gray-500 mb-1">
              <span className="text-[11px] font-semibold">Cancelled</span>
              <div className="w-6 h-6 rounded-lg bg-red-50 text-red-600 flex items-center justify-center">
                <XCircle className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="text-2xl font-black text-red-600">
              {analytics?.cancelledCount ?? 0}
            </div>
            <span className="text-[10px] text-red-500 font-medium">Released slots</span>
          </div>
          <div className="admin-revenue col-span-full rounded-2xl border p-4">
            <div className="flex items-center justify-between text-gray-500 mb-1">
              <span className="text-[11px] font-semibold">Today&apos;s Income</span>
              <div className="w-6 h-6 rounded-lg bg-green-50 text-green-600 flex items-center justify-center">
                <IndianRupee className="w-3.5 h-3.5" aria-hidden="true" />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-2xl font-black text-green-700" aria-live="polite">
                {analytics?.todayISO === incomeDay && analytics.todayIncome === null
                  ? 'Unavailable'
                  : rupees.format(analytics?.todayISO === incomeDay ? analytics.todayIncome ?? 0 : 0)}
              </div>
              <button
                type="button"
                onClick={handleClearIncome}
                disabled={isClearingIncome || analytics?.todayISO !== incomeDay || !(analytics.todayIncome > 0)}
                className="rounded-xl bg-red-50 px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-50"
                aria-label="Clear today's income"
              >
                {isClearingIncome ? 'Clearing…' : 'Clear'}
              </button>
            </div>
          </div>
        </section>

        {/* Quick Filter Tabs for Appointments */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-brand-900">Appointments Feed</h2>
            <Link
              href="/admin/bookings"
              className="text-xs font-semibold text-brand-600 flex items-center gap-1 hover:underline"
            >
              <span>View All</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {/* Tabs */}
          <div className="bg-brand-100/50 p-1 rounded-xl grid grid-cols-3 gap-1 text-xs font-bold text-center">
            <button
              onClick={() => setActiveTab('today')}
              className={`py-2 rounded-lg transition-all ${
                activeTab === 'today'
                  ? 'bg-brand-600 text-white shadow-sm'
                  : 'text-gray-600 hover:text-brand-900'
              }`}
            >
              Today ({todayBookings.length})
            </button>
            <button
              onClick={() => setActiveTab('tomorrow')}
              className={`py-2 rounded-lg transition-all ${
                activeTab === 'tomorrow'
                  ? 'bg-brand-600 text-white shadow-sm'
                  : 'text-gray-600 hover:text-brand-900'
              }`}
            >
              Tomorrow ({tomorrowBookings.length})
            </button>
            <button
              onClick={() => setActiveTab('all')}
              className={`py-2 rounded-lg transition-all ${
                activeTab === 'all'
                  ? 'bg-brand-600 text-white shadow-sm'
                  : 'text-gray-600 hover:text-brand-900'
              }`}
            >
              Both ({todayBookings.length + tomorrowBookings.length})
            </button>
          </div>

          {/* Appointments List */}
          {isLoading ? (
            <div className="py-12 flex items-center justify-center text-brand-600">
              <Loader2 className="w-6 h-6 animate-spin" />
            </div>
          ) : displayedList.length === 0 ? (
            <div className="bg-white border border-brand-100 rounded-2xl p-8 text-center space-y-2 shadow-sm">
              <div className="w-12 h-12 rounded-2xl bg-brand-50 text-brand-500 flex items-center justify-center mx-auto">
                <CalendarCheck className="w-6 h-6" />
              </div>
              <p className="text-xs font-bold text-brand-900">No Bookings Yet</p>
              <p className="text-[11px] text-gray-500">
                New appointments booked by customers will show up here automatically.
              </p>
            </div>
          ) : (
            <div className="grid gap-3 lg:grid-cols-2">
              {displayedList.map((booking) => {
                const isItemUpdating = isUpdating === booking.id;
                const statusColors = {
                  confirmed: 'bg-green-50 text-green-700 border-green-200',
                  completed: 'bg-blue-50 text-blue-700 border-blue-200',
                  cancelled: 'bg-emerald-50 text-emerald-800 border-emerald-300',
                  no_show: 'bg-gray-100 text-gray-600 border-gray-200',
                };

                return (
                  <div
                    key={booking.id}
                    className="bg-white border border-brand-100 rounded-2xl p-4 shadow-sm space-y-3 hover:border-brand-200 transition-all"
                  >
                    {/* Top Row: Ref & Status */}
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-bold text-brand-700 bg-brand-50 px-2 py-0.5 rounded-md">
                        {booking.booking_reference}
                      </span>
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                          statusColors[booking.status] || 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        {booking.status}
                      </span>
                    </div>

                    {/* Customer & Service Info */}
                    <div className="flex items-start justify-between">
                      <div>
                        <h3 className="font-bold text-sm text-brand-900">
                          {booking.customer?.full_name || 'Guest'}
                        </h3>
                        <div className="flex items-center gap-2 mt-1 text-xs text-gray-600 font-medium">
                          <span className="flex items-center gap-1">
                            <Scissors className="w-3.5 h-3.5 text-brand-500" />
                            {booking.service?.name}
                          </span>
                          <span>•</span>
                          <span className="text-brand-700 font-bold">₹{booking.service?.price}</span>
                        </div>
                      </div>

                      {/* Time Badge */}
                      <div className="bg-brand-50 px-2.5 py-1.5 rounded-xl border border-brand-100 text-right">
                        <div className="text-xs font-black text-brand-900 flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-brand-600" />
                          {formatTime12h(booking.start_time)}
                        </div>
                        <div className="text-[10px] text-gray-500 font-medium">
                          {booking.appointment_date}
                        </div>
                      </div>
                    </div>

                    {/* Action Bar */}
                    <div className="pt-2 border-t border-brand-50 flex items-center justify-between gap-2">
                      {/* Direct Phone Dial Button */}
                      {booking.status !== 'cancelled' && booking.status !== 'completed' && booking.customer?.phone && <a
                        href={`tel:+91${booking.customer?.phone || ''}`}
                        className="flex-1 py-2 px-3 bg-green-50 hover:bg-green-100 active:scale-95 text-green-700 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-all"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>Call ({booking.customer?.phone?.slice(-4) || 'Direct'})</span>
                      </a>}

                      {/* Complete Button */}
                      {booking.status === 'confirmed' && (
                        <button
                          type="button"
                          disabled={isItemUpdating}
                          onClick={() => {
                            const amount = booking.service?.price;
                            if (amount !== undefined && confirm(`Complete this appointment and confirm payment of ${rupees.format(amount)}?`)) {
                              handleUpdateStatus(booking.id, 'completed');
                            }
                          }}
                          className="py-2 px-3 bg-brand-50 hover:bg-brand-100 text-brand-700 font-bold text-xs rounded-xl flex items-center justify-center gap-1 transition-all active:scale-95 disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Done</span>
                        </button>
                      )}

                      {/* Cancel Button */}
                      {booking.status === 'confirmed' && (
                        <button
                          type="button"
                          disabled={isItemUpdating}
                          onClick={() => {
                            if (confirm(`Cancel booking for ${booking.customer?.full_name}?`)) {
                              handleUpdateStatus(booking.id, 'cancelled');
                            }
                          }}
                          className="py-2 px-2.5 text-gray-400 hover:text-red-600 active:scale-95 rounded-xl transition-colors"
                          aria-label="Cancel Booking"
                        >
                          <XCircle className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Service Popularity Breakdown */}
        {analytics?.serviceStats && Object.keys(analytics.serviceStats).length > 0 && (
          <section className="bg-white border border-brand-100 rounded-2xl p-4 shadow-sm space-y-3">
            <h3 className="flex items-center gap-2 font-semibold text-brand-900">
              <TrendingUp className="w-4 h-4 text-brand-600" />
              Service Demand
            </h3>
            <div className="space-y-2">
              {Object.entries(analytics.serviceStats).map(([serviceName, count]: [string, any]) => (
                <div key={serviceName} className="grid grid-cols-[minmax(0,1fr)_minmax(6rem,40%)] items-center gap-3 text-xs">
                  <span className="text-gray-600 font-medium">{serviceName}</span>
                  <div className="flex items-center gap-2">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-brand-50">
                      <div
                        className="bg-brand-600 h-full rounded-full"
                        style={{
                          width: `${Math.min(100, (count / (analytics.totalBookings || 1)) * 100)}%`,
                        }}
                      />
                    </div>
                    <span className="font-bold text-brand-900 w-6 text-right">{count}</span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
