'use client';

import { useState, useEffect } from 'react';
import {
  Clock,
  Plus,
  Copy,
  CheckCircle2,
  XCircle,
  Ban,
  Calendar,
  AlertTriangle,
  Loader2,
  Phone,
  User,
  Coffee,
  Trash2,
  RefreshCw,
} from 'lucide-react';
import { TimeSlot, Booking, BreakTime } from '@/types';
import { formatTime12h } from '@/lib/timezone';

export default function AdminSlotsPage() {
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [allowedDays, setAllowedDays] = useState<{
    today: { dateISO: string; shortFormatted: string; dateFormatted: string };
    tomorrow: { dateISO: string; shortFormatted: string; dateFormatted: string };
  } | null>(null);

  const [slots, setSlots] = useState<TimeSlot[]>([]);
  const [closedDates, setClosedDates] = useState<string[]>([]);
  const storeClosed = closedDates.includes(selectedDate);
  const [summary, setSummary] = useState({ total: 0, booked: 0, available: 0, blocked: 0 });
  const [breaks, setBreaks] = useState<BreakTime[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Modals state
  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [showBreakModal, setShowBreakModal] = useState(false);
  const [selectedSlotDetails, setSelectedSlotDetails] = useState<TimeSlot | null>(null);
  const [slotBookingDetails, setSlotBookingDetails] = useState<Booking | null>(null);
  const [isActionLoading, setIsActionLoading] = useState(false);
  const [slotEdit, setSlotEdit] = useState<{ start: string; end: string; capacity: string } | null>(null);
  const [slotError, setSlotError] = useState('');

  // Bulk Generator Form
  const [genOpeningTime, setGenOpeningTime] = useState('10:00');
  const [genClosingTime, setGenClosingTime] = useState('21:00');
  const [genInterval, setGenInterval] = useState('60');
  const [genCapacity, setGenCapacity] = useState('1');
  const [genApplyTarget, setGenApplyTarget] = useState<'selected' | 'both'>('selected');

  // Break Time Form
  const [breakStart, setBreakStart] = useState('14:00');
  const [breakEnd, setBreakEnd] = useState('15:00');
  const [breakReason, setBreakReason] = useState('Lunch Break');

  const loadSlots = async (dateISO?: string) => {
    try {
      setIsLoading(true);
      const url = dateISO ? `/api/slots?date=${dateISO}` : '/api/slots';
      const [slotRes, breakRes] = await Promise.all([fetch(url), fetch('/api/breaks')]);

      const slotData = await slotRes.json();
      const breakData = await breakRes.json();

      if (slotData.success) {
        setSlots(slotData.slots || []);
        setClosedDates(slotData.closedDates?.map((closure: { date: string }) => closure.date) || []);
        setSummary(slotData.summary || { total: 0, booked: 0, available: 0, blocked: 0 });
        if (slotData.allowedDays) {
          setAllowedDays(slotData.allowedDays);
          if (!selectedDate && !dateISO) {
            setSelectedDate(slotData.allowedDays.today.dateISO);
          }
        }
      }

      if (breakData.success) {
        setBreaks(breakData.breaks || []);
      }
    } catch (err) {
      console.error('Failed to load slots', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadSlots(selectedDate || undefined);
  }, [selectedDate]);

  const saveSlotChange = async (slot: TimeSlot, deleting: boolean) => {
    if (deleting && !confirm(`Delete the ${formatTime12h(slot.start_time)} slot?`)) return;
    setIsActionLoading(true);
    setSlotError('');
    try {
      const res = await fetch('/api/slots/manage', {
        method: deleting ? 'DELETE' : 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: slot.slot_date,
          originalStart: slot.start_time.slice(0, 5),
          ...slotEdit,
          capacity: Number(slotEdit?.capacity),
        }),
      });
      const result = await res.json();
      if (!res.ok || !result.success) {
        setSlotError(result.error || 'Failed to save slot changes.');
        return;
      }
      setSelectedSlotDetails(null);
      setSlotEdit(null);
      await loadSlots(slot.slot_date);
    } catch {
      setSlotError('Failed to save slot changes.');
    } finally {
      setIsActionLoading(false);
    }
  };

  // Handle Blocking a slot
  const handleBlockSlot = async (slot: TimeSlot) => {
    try {
      setIsActionLoading(true);
      const res = await fetch('/api/slots/block', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: slot.slot_date,
          startTime: slot.start_time,
          endTime: slot.end_time,
          reason: 'Blocked by Admin',
        }),
      });
      const data = await res.json();
      if (data.success) {
        setSelectedSlotDetails(null);
        await loadSlots(selectedDate);
      }
    } catch (e) {
      console.error('Block failed', e);
    } finally {
      setIsActionLoading(false);
    }
  };

  // Handle Unblocking a slot
  const handleUnblockSlot = async (slot: TimeSlot) => {
    try {
      setIsActionLoading(true);
      const res = await fetch(
        `/api/slots/block?date=${slot.slot_date}&startTime=${slot.start_time}`,
        { method: 'DELETE' }
      );
      const data = await res.json();
      if (data.success) {
        setSelectedSlotDetails(null);
        await loadSlots(selectedDate);
      }
    } catch (e) {
      console.error('Unblock failed', e);
    } finally {
      setIsActionLoading(false);
    }
  };

  // Inspect Booked Slot details
  const handleInspectBookedSlot = async (slot: TimeSlot) => {
    setSelectedSlotDetails(slot);
    setSlotBookingDetails(null);
    try {
      const res = await fetch(`/api/bookings?date=${slot.slot_date}`);
      const data = await res.json();
      if (data.success && data.bookings) {
        const found = data.bookings.find(
          (b: Booking) =>
            b.appointment_date === slot.slot_date &&
            b.start_time.startsWith(slot.start_time.slice(0, 5)) &&
            b.status === 'confirmed'
        );
        setSlotBookingDetails(found || null);
      }
    } catch (e) {
      console.error('Failed to fetch slot bookings', e);
    }
  };

  // Cancel Booking from Slot Inspector
  const handleCancelSlotBooking = async (bookingId: string) => {
    if (!confirm('Cancel this customer booking? Capacity will immediately be restored.')) return;
    try {
      setIsActionLoading(true);
      const res = await fetch(`/api/bookings/${bookingId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'cancelled' }),
      });
      const data = await res.json();
      if (data.success) {
        setSelectedSlotDetails(null);
        await loadSlots(selectedDate);
      }
    } catch (e) {
      console.error('Failed to cancel booking', e);
    } finally {
      setIsActionLoading(false);
    }
  };

  // Handle Bulk Slot Generation
  const handleGenerateSlots = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDate && !allowedDays) return;

    try {
      setIsActionLoading(true);
      setSlotError('');
      const targets =
        genApplyTarget === 'both' && allowedDays
          ? [allowedDays.today.dateISO, allowedDays.tomorrow.dateISO]
          : [selectedDate];

      if (targets.some(date => closedDates.includes(date))) throw new Error('Store Closed. Choose an open date.');
      for (const targetDate of targets) {
        const response = await fetch('/api/slots/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            date: targetDate,
            openingTime: genOpeningTime,
            closingTime: genClosingTime,
            intervalMinutes: Number(genInterval),
            capacity: Number(genCapacity),
          }),
        });
        const data = await response.json();
        if (!data.success) throw new Error(data.error || 'Failed to generate slots.');
      }

      setShowGenerateModal(false);
      await loadSlots(selectedDate);
    } catch (e) {
      setSlotError(e instanceof Error ? e.message : 'Failed to generate slots.');
    } finally {
      setIsActionLoading(false);
    }
  };

  // Copy Today to Tomorrow
  const handleCopyTodayToTomorrow = async () => {
    if (!confirm("Copy today's active slot configuration to tomorrow?")) return;
    try {
      setIsActionLoading(true);
      const res = await fetch('/api/slots/copy', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        if (allowedDays) {
          setSelectedDate(allowedDays.tomorrow.dateISO);
        }
        await loadSlots(allowedDays?.tomorrow.dateISO);
      } else setSlotError(data.error || 'No slots could be copied.');
    } catch (e) {
      console.error('Copy slots failed', e);
    } finally {
      setIsActionLoading(false);
    }
  };

  // Add Break Time
  const handleAddBreak = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsActionLoading(true);
      const res = await fetch('/api/breaks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          start_time: breakStart,
          end_time: breakEnd,
          reason: breakReason,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setShowBreakModal(false);
        await loadSlots(selectedDate);
      }
    } catch (e) {
      console.error('Add break failed', e);
    } finally {
      setIsActionLoading(false);
    }
  };

  // Delete Break Time
  const handleDeleteBreak = async (breakId: string) => {
    try {
      setIsActionLoading(true);
      await fetch(`/api/breaks?id=${breakId}`, { method: 'DELETE' });
      await loadSlots(selectedDate);
    } catch (e) {
      console.error('Delete break failed', e);
    } finally {
      setIsActionLoading(false);
    }
  };

  return (
    <div className="flex flex-col flex-1 pb-10">
      {/* Top Header */}
      <header className="px-5 pt-6 pb-4 bg-white border-b border-brand-100 flex items-center justify-between sticky top-0 z-30">
        <div>
          <h1 className="text-lg font-black text-brand-900 leading-tight">Slot Management</h1>
          <p className="text-xs text-gray-500">Manage Today & Tomorrow Appointments</p>
        </div>
        <button
          onClick={() => loadSlots(selectedDate)}
          className="w-8 h-8 rounded-full bg-brand-50 text-brand-700 flex items-center justify-center hover:bg-brand-100 transition-all"
        >
          <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
        </button>
      </header>

      <div className="px-5 pt-4 space-y-5">
        {/* Slot Overview Counter Cards */}
        <section className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="bg-white border border-brand-100 rounded-2xl p-2.5 text-center shadow-sm">
            <span className="text-[10px] font-semibold text-gray-500 block">Total</span>
            <span className="text-lg font-black text-gray-900">{summary.total}</span>
          </div>

          <div className="bg-blue-50/60 border border-blue-200/80 rounded-2xl p-2.5 text-center shadow-sm">
            <span className="text-[10px] font-semibold text-blue-700 block">Booked</span>
            <span className="text-lg font-black text-blue-900">{summary.booked}</span>
          </div>

          <div className="bg-green-50/60 border border-green-200/80 rounded-2xl p-2.5 text-center shadow-sm">
            <span className="text-[10px] font-semibold text-green-700 block">Available</span>
            <span className="text-lg font-black text-green-800">{summary.available}</span>
          </div>

          <div className="bg-red-50/60 border border-red-200/80 rounded-2xl p-2.5 text-center shadow-sm">
            <span className="text-[10px] font-semibold text-red-700 block">Blocked</span>
            <span className="text-lg font-black text-red-800">{summary.blocked}</span>
          </div>
        </section>

        {/* Date Selector: TODAY vs TOMORROW */}
        {allowedDays && (
          <section className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setSelectedDate(allowedDays.today.dateISO)}
              className={`p-3.5 rounded-2xl border text-left transition-all ${
                selectedDate === allowedDays.today.dateISO
                  ? 'bg-gradient-to-br from-brand-900 to-brand-700 text-white border-brand-800 shadow-soft'
                  : 'bg-white border-brand-100 text-gray-800 hover:border-brand-200'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span
                  className={`text-[9px] uppercase font-black px-1.5 py-0.5 rounded ${
                    selectedDate === allowedDays.today.dateISO
                      ? 'bg-white/20 text-white'
                      : 'bg-brand-50 text-brand-700'
                  }`}
                >
                  TODAY
                </span>
                <Calendar className="w-3.5 h-3.5 opacity-80" />
              </div>
              <div className="text-sm font-black">{allowedDays.today.dateFormatted}</div>
            </button>

            <button
              type="button"
              onClick={() => setSelectedDate(allowedDays.tomorrow.dateISO)}
              className={`p-3.5 rounded-2xl border text-left transition-all ${
                selectedDate === allowedDays.tomorrow.dateISO
                  ? 'bg-gradient-to-br from-brand-900 to-brand-700 text-white border-brand-800 shadow-soft'
                  : 'bg-white border-brand-100 text-gray-800 hover:border-brand-200'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span
                  className={`text-[9px] uppercase font-black px-1.5 py-0.5 rounded ${
                    selectedDate === allowedDays.tomorrow.dateISO
                      ? 'bg-white/20 text-white'
                      : 'bg-brand-50 text-brand-700'
                  }`}
                >
                  TOMORROW
                </span>
                <Calendar className="w-3.5 h-3.5 opacity-80" />
              </div>
              <div className="text-sm font-black">{allowedDays.tomorrow.dateFormatted}</div>
            </button>
          </section>
        )}

        {/* Action Controls: Add Slots & Break Management */}
        {storeClosed && <p role="status" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-bold text-red-800">Store Closed</p>}
        {slotError && !selectedSlotDetails && !showGenerateModal && <p role="alert" className="text-xs text-red-700">{slotError}</p>}
        <section className="flex items-center gap-2">
          <button
            type="button"
            disabled={isLoading || storeClosed}
            onClick={() => { setSlotError(''); setShowGenerateModal(true); }}
            className="flex-1 py-2.5 px-3 bg-brand-600 hover:bg-brand-700 active:scale-95 text-white font-bold text-xs rounded-xl shadow-soft flex items-center justify-center gap-1.5 transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>+ Add / Generate Slots</span>
          </button>

          <button
            type="button"
            onClick={handleCopyTodayToTomorrow}
            disabled={isLoading || !!allowedDays && closedDates.includes(allowedDays.tomorrow.dateISO)}
            title="Copy Today's Schedule to Tomorrow"
            className="py-2.5 px-3 bg-brand-50 hover:bg-brand-100 text-brand-700 font-bold text-xs rounded-xl flex items-center justify-center gap-1 transition-all active:scale-95 border border-brand-200/80"
          >
            <Copy className="w-4 h-4" />
            <span>Copy to Tomorrow</span>
          </button>

          <button
            type="button"
            onClick={() => setShowBreakModal(true)}
            className="p-2.5 bg-amber-50 hover:bg-amber-100 text-amber-700 rounded-xl border border-amber-200/80 transition-all active:scale-95"
            aria-label="Manage Breaks"
          >
            <Coffee className="w-4 h-4" />
          </button>
        </section>

        {/* Break times pills */}
        {breaks.length > 0 && (
          <div className="bg-amber-50/60 border border-amber-200 rounded-xl p-2.5 flex items-center justify-between text-xs text-amber-800">
            <div className="flex items-center gap-2">
              <Coffee className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                Break: <strong>{formatTime12h(breaks[0].start_time)} – {formatTime12h(breaks[0].end_time)}</strong> ({breaks[0].reason})
              </span>
            </div>
            <button
              type="button"
              onClick={() => handleDeleteBreak(breaks[0].id)}
              className="text-amber-500 hover:text-amber-800"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Time Slot Cards Grid */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold text-gray-700 uppercase tracking-wider">
              {selectedDate === allowedDays?.today.dateISO ? "Today's Schedule" : "Tomorrow's Schedule"}
            </h2>
            <div className="flex items-center gap-3 text-[10px] font-semibold">
              <span className="flex items-center gap-1 text-green-700">
                <span className="w-2 h-2 rounded-full bg-green-500" /> Available
              </span>
              <span className="flex items-center gap-1 text-blue-700">
                <span className="w-2 h-2 rounded-full bg-blue-500" /> Booked
              </span>
              <span className="flex items-center gap-1 text-red-700">
                <span className="w-2 h-2 rounded-full bg-red-500" /> Blocked
              </span>
            </div>
          </div>

          {isLoading ? (
            <div className="py-12 flex items-center justify-center text-brand-600">
              <Loader2 className="w-6 h-6 animate-spin" />
            </div>
          ) : storeClosed ? (
            <p className="rounded-xl bg-white p-4 text-xs text-gray-600">Slots will become eligible for bookings when this date reopens.</p>
          ) : slots.length === 0 ? (
            <div className="bg-white border border-brand-100 rounded-2xl p-8 text-center text-xs text-gray-500">
              No slots found. Tap <strong>+ Add / Generate Slots</strong> to create appointments.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              {slots.map((slot) => {
                const isBooked = (slot.booked_count || 0) >= slot.capacity;
                const isBlocked = slot.is_blocked || slot.is_break;

                let cardStyle = 'bg-white border-green-200 hover:border-green-400 text-gray-900';
                let statusLabel = 'Available';
                let statusBadge = 'bg-green-50 text-green-700 border-green-200';

                if (isBlocked) {
                  cardStyle = 'bg-red-50/50 border-red-200 text-red-900';
                  statusLabel = slot.is_break ? 'Break' : 'Blocked';
                  statusBadge = 'bg-red-100 text-red-700 border-red-300';
                } else if (isBooked) {
                  cardStyle = 'bg-blue-50/50 border-blue-200 text-blue-900';
                  statusLabel = 'Booked';
                  statusBadge = 'bg-blue-100 text-blue-700 border-blue-300';
                } else if (slot.is_expired) {
                  cardStyle = 'bg-gray-50 border-gray-200 text-gray-400 opacity-60';
                  statusLabel = 'Passed';
                  statusBadge = 'bg-gray-200 text-gray-600 border-gray-300';
                }

                return (
                  <button
                    type="button"
                    key={slot.id || slot.start_time}
                    onClick={() => {
                      setSlotEdit(null);
                      setSlotError('');
                      setSlotBookingDetails(null);
                      if ((slot.booked_count || 0) > 0) {
                        handleInspectBookedSlot(slot);
                      } else {
                        setSelectedSlotDetails(slot);
                      }
                    }}
                    className={`p-3.5 rounded-2xl border text-left transition-all active:scale-95 shadow-sm flex flex-col justify-between min-h-[82px] ${cardStyle}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-sm">{formatTime12h(slot.start_time)}</span>
                      <span
                        className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-md border ${statusBadge}`}
                      >
                        {statusLabel}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-gray-500 mt-2 font-medium">
                      <span>Cap: {slot.capacity}</span>
                      <span className="text-[10px] text-brand-600 underline">Tap to manage</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* SLOT DETAIL & ACTION BOTTOM SHEET */}
      {selectedSlotDetails && (
        <div className="fixed inset-0 z-50 bg-brand-950/60 backdrop-blur-sm flex items-end justify-center p-3 animate-fadeIn">
          <div className="admin-dialog-panel w-full max-w-lg space-y-4 rounded-2xl bg-white p-5 shadow-elevated sm:p-6">
            <div className="flex items-center justify-between pb-2 border-b border-brand-50">
              <div>
                <h3 className="font-black text-base text-brand-900">
                  {formatTime12h(selectedSlotDetails.start_time)} Slot
                </h3>
                <p className="text-xs text-gray-500">
                  {selectedSlotDetails.slot_date} (Capacity: {selectedSlotDetails.capacity})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSlotDetails(null)}
                className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-gray-500"
              >
                ✕
              </button>
            </div>

            {slotEdit ? (
              <form className="space-y-3" onSubmit={(event) => {
                event.preventDefault();
                void saveSlotChange(selectedSlotDetails, false);
              }}>
                <div className="grid grid-cols-2 gap-2">
                  <label className="text-xs font-semibold">Start time
                    <input type="time" required disabled={Boolean(selectedSlotDetails.booked_count)}
                      className="mt-1 w-full rounded-lg border p-2" value={slotEdit.start}
                      onChange={(event) => setSlotEdit({ ...slotEdit, start: event.target.value })} />
                  </label>
                  <label className="text-xs font-semibold">End time
                    <input type="time" required disabled={Boolean(selectedSlotDetails.booked_count)}
                      className="mt-1 w-full rounded-lg border p-2" value={slotEdit.end}
                      onChange={(event) => setSlotEdit({ ...slotEdit, end: event.target.value })} />
                  </label>
                </div>
                <label className="block text-xs font-semibold">Capacity
                  <input type="number" required min={Math.max(1, selectedSlotDetails.booked_count || 0)}
                    max={2147483647} className="mt-1 w-full rounded-lg border p-2" value={slotEdit.capacity}
                    onChange={(event) => setSlotEdit({ ...slotEdit, capacity: event.target.value })} />
                </label>
                <div className="flex gap-2">
                  <button type="submit" disabled={isActionLoading} className="rounded-xl bg-brand-600 px-3 py-2 text-sm font-bold text-white">Save changes</button>
                  <button type="button" disabled={isActionLoading} onClick={() => { setSlotEdit(null); setSlotError(''); }}
                    className="rounded-xl border px-3 py-2 text-sm font-bold">Cancel</button>
                </div>
              </form>
            ) : (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" disabled={isActionLoading} className="rounded-xl border px-3 py-2 text-sm font-bold text-brand-700"
                    onClick={() => {
                      setSlotError('');
                      setSlotEdit({
                        start: selectedSlotDetails.start_time.slice(0, 5),
                        end: selectedSlotDetails.end_time.slice(0, 5),
                        capacity: String(selectedSlotDetails.capacity),
                      });
                    }}>Edit slot</button>
                  <button type="button" disabled={isActionLoading || Boolean(selectedSlotDetails.booked_count)}
                    onClick={() => void saveSlotChange(selectedSlotDetails, true)}
                    className="flex items-center justify-center gap-1 rounded-xl border border-red-200 px-3 py-2 text-sm font-bold text-red-700 disabled:opacity-50">
                    <Trash2 size={14} /> Delete slot
                  </button>
                </div>
                {Boolean(selectedSlotDetails.booked_count) && <p className="text-xs text-gray-500">Cancel confirmed bookings to change the time or delete this slot.</p>}
              </div>
            )}
            {slotError && <p role="alert" className="text-sm text-red-700">{slotError}</p>}

            {/* If slot is booked, show customer details and call button */}
            {(selectedSlotDetails.booked_count || 0) > 0 && slotBookingDetails ? (
              <div className="space-y-3 bg-blue-50/60 border border-blue-200 rounded-2xl p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-blue-700">Active Customer Booking</span>
                  <span className="font-mono font-bold text-brand-800">
                    {slotBookingDetails.booking_reference}
                  </span>
                </div>

                <div className="space-y-1">
                  <p className="font-bold text-sm text-gray-900 flex items-center gap-1.5">
                    <User className="w-4 h-4 text-brand-600" />
                    {slotBookingDetails.customer?.full_name}
                  </p>
                  <p className="text-xs text-gray-600 font-mono">
                    +91 {slotBookingDetails.customer?.phone}
                  </p>
                  <p className="text-xs text-brand-700 font-medium">
                    Service: {slotBookingDetails.service?.name} (₹{slotBookingDetails.service?.price})
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <a
                    href={`tel:+91${slotBookingDetails.customer?.phone}`}
                    className="py-2.5 px-3 bg-green-600 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 active:scale-95 transition-all shadow-sm"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>Call Guest</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => handleCancelSlotBooking(slotBookingDetails.id)}
                    disabled={isActionLoading}
                    className="py-2.5 px-3 bg-red-600 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 active:scale-95 transition-all"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Cancel Booking</span>
                  </button>
                </div>
              </div>
            ) : selectedSlotDetails.is_blocked ? (
              <div className="space-y-3 text-center py-2">
                <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto">
                  <Ban className="w-6 h-6" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-gray-900">Slot Currently Blocked</h4>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Customers cannot book this slot until unblocked.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleUnblockSlot(selectedSlotDetails)}
                  disabled={isActionLoading}
                  className="w-full py-3 bg-green-600 hover:bg-green-700 text-white font-bold text-xs rounded-xl shadow-soft flex items-center justify-center gap-1.5 active:scale-95 transition-all"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Unblock This Slot</span>
                </button>
              </div>
            ) : (
              <div className="space-y-3 text-center py-2">
                <div className="w-12 h-12 rounded-2xl bg-brand-50 text-brand-600 flex items-center justify-center mx-auto">
                  <Clock className="w-6 h-6" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-gray-900">Available For Bookings</h4>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Slot is open for customer appointments.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleBlockSlot(selectedSlotDetails)}
                  disabled={isActionLoading}
                  className="w-full py-3 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-xl shadow-sm flex items-center justify-center gap-1.5 active:scale-95 transition-all"
                >
                  <Ban className="w-4 h-4" />
                  <span>Block Slot from Customers</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* BULK GENERATE SLOTS MODAL */}
      {showGenerateModal && (
        <div className="fixed inset-0 z-50 bg-brand-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-3 animate-fadeIn">
          <form
            onSubmit={handleGenerateSlots}
            className="admin-dialog-panel w-full max-w-lg space-y-4 rounded-2xl bg-white p-5 shadow-elevated sm:p-6"
          >
            <div className="flex items-center justify-between pb-2 border-b border-brand-50">
              <h3 className="font-black text-base text-brand-900">Generate Slots</h3>
              <button
                type="button"
                onClick={() => setShowGenerateModal(false)}
                className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-gray-500"
              >
                ✕
              </button>
            </div>
            {slotError && <p role="alert" className="text-xs text-red-700">{slotError}</p>}

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Opening Time</label>
                  <input
                    type="time"
                    value={genOpeningTime}
                    onChange={(e) => setGenOpeningTime(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-brand-50/50 border border-brand-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Closing Time</label>
                  <input
                    type="time"
                    value={genClosingTime}
                    onChange={(e) => setGenClosingTime(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-brand-50/50 border border-brand-200 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Interval (Mins)</label>
                  <select
                    value={genInterval}
                    onChange={(e) => setGenInterval(e.target.value)}
                    className="w-full px-3 py-2 bg-brand-50/50 border border-brand-200 rounded-xl"
                  >
                    <option value="30">30 minutes</option>
                    <option value="45">45 minutes</option>
                    <option value="60">60 minutes (1 Hour)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Capacity</label>
                  <input
                    type="number"
                    min="1"
                    max="10"
                    value={genCapacity}
                    onChange={(e) => setGenCapacity(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-brand-50/50 border border-brand-200 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Apply To</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setGenApplyTarget('selected')}
                    className={`py-2 px-3 rounded-xl border font-bold text-center ${
                      genApplyTarget === 'selected'
                        ? 'bg-brand-600 text-white border-brand-600'
                        : 'bg-white border-brand-100 text-gray-700'
                    }`}
                  >
                    Selected Day Only
                  </button>
                  <button
                    type="button"
                    onClick={() => setGenApplyTarget('both')}
                    className={`py-2 px-3 rounded-xl border font-bold text-center ${
                      genApplyTarget === 'both'
                        ? 'bg-brand-600 text-white border-brand-600'
                        : 'bg-white border-brand-100 text-gray-700'
                    }`}
                  >
                    Today & Tomorrow
                  </button>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={isActionLoading}
              className="w-full py-3.5 bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs rounded-xl shadow-soft flex items-center justify-center gap-1.5 transition-all active:scale-95 disabled:opacity-50"
            >
              {isActionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Create Slots</span>}
            </button>
          </form>
        </div>
      )}

      {/* BREAK MANAGEMENT MODAL */}
      {showBreakModal && (
        <div className="fixed inset-0 z-50 bg-brand-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-3 animate-fadeIn">
          <form
            onSubmit={handleAddBreak}
            className="admin-dialog-panel w-full max-w-lg space-y-4 rounded-2xl bg-white p-5 shadow-elevated sm:p-6"
          >
            <div className="flex items-center justify-between pb-2 border-b border-brand-50">
              <h3 className="font-black text-base text-brand-900">Configure Break Time</h3>
              <button
                type="button"
                onClick={() => setShowBreakModal(false)}
                className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-gray-500"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Start Time</label>
                  <input
                    type="time"
                    value={breakStart}
                    onChange={(e) => setBreakStart(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-brand-50/50 border border-brand-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">End Time</label>
                  <input
                    type="time"
                    value={breakEnd}
                    onChange={(e) => setBreakEnd(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-brand-50/50 border border-brand-200 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Reason</label>
                <input
                  type="text"
                  value={breakReason}
                  onChange={(e) => setBreakReason(e.target.value)}
                  placeholder="e.g. Lunch Break, Staff Tea"
                  required
                  className="w-full px-3 py-2 bg-brand-50/50 border border-brand-200 rounded-xl"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isActionLoading}
              className="w-full py-3.5 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl shadow-soft flex items-center justify-center gap-1.5 transition-all active:scale-95"
            >
              <span>Save Break Time</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
