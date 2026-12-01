'use client';

import { displayDay, shiftDay, type PublicClosure } from '@/lib/closure-dates';

import { useState, useEffect, useMemo, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  Scissors,
  Sparkles,
  Clock,
  Calendar,
  CheckCircle2,
  AlertCircle,
  Loader2,
  User,
  Phone,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Service, TimeSlot } from '@/types';
import { formatTime12h, isValidIndianPhone } from '@/lib/timezone';
import { SLOT_CONFLICT_MESSAGE } from '@/lib/booking-conflict';
import '../../styles.css';
import styles from './booking-notice.module.css';

function BookPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedServiceId = searchParams.get('service');

  // Form State
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [closedDates, setClosedDates] = useState<(PublicClosure & { nextDate: string; nextBookingDate: string | null })[]>([]);
  const selectedClosure = closedDates.find(closure => closure.date === selectedDate);
  const [selectedTime, setSelectedTime] = useState<string>('');
  const [notes, setNotes] = useState('');

  // Data State
  const [services, setServices] = useState<Service[]>([]);
  const [slots, setSlots] = useState<TimeSlot[]>([]);
  const [allowedDays, setAllowedDays] = useState<{
    today: { dateISO: string; fullLabel: string; shortFormatted: string; dateFormatted: string };
    tomorrow: { dateISO: string; fullLabel: string; shortFormatted: string; dateFormatted: string };
  } | null>(null);

  // UI State
  const [isLoadingServices, setIsLoadingServices] = useState(true);
  const [isLoadingSlots, setIsLoadingSlots] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitInFlight = useRef(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showSlotConflict, setShowSlotConflict] = useState(false);
  const conflictDialog = useRef<HTMLDialogElement>(null);
  const chooseSlotButton = useRef<HTMLButtonElement>(null);
  const submitButton = useRef<HTMLButtonElement>(null);
  const timeSlotsHeading = useRef<HTMLHeadingElement>(null);
  const [validationErrors, setValidationErrors] = useState<{ [key: string]: string }>({});
  const selectedServices = useMemo(
    () => services.filter((service) => selectedServiceIds.includes(service.id)),
    [services, selectedServiceIds]
  );
  const totalPrice = selectedServices.reduce((total, service) => total + service.price, 0);
  const totalDuration = selectedServices.reduce((total, service) => total + service.duration_minutes, 0);
  const [slotRevision, setSlotRevision] = useState(0);

  useEffect(() => {
    const dialog = conflictDialog.current;
    if (!showSlotConflict || !dialog) return;

    const { documentElement, body } = document;
    const rootOverflow = documentElement.style.overflow;
    const bodyOverflow = body.style.overflow;
    documentElement.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    dialog.showModal();
    chooseSlotButton.current?.focus({ preventScroll: true });

    return () => {
      dialog.close();
      documentElement.style.overflow = rootOverflow;
      body.style.overflow = bodyOverflow;
    };
  }, [showSlotConflict]);

  function dismissSlotConflict(chooseAnotherSlot = false) {
    conflictDialog.current?.close();
    setShowSlotConflict(false);
    const heading = timeSlotsHeading.current;
    if (chooseAnotherSlot) {
      heading?.focus({ preventScroll: true });
      heading?.scrollIntoView({
        block: 'start',
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      });
    } else {
      const returnTarget = submitButton.current?.disabled ? heading : submitButton.current;
      returnTarget?.focus({ preventScroll: true });
    }
  }

  // 1. Fetch active services
  useEffect(() => {
    async function fetchServices() {
      try {
        setIsLoadingServices(true);
        const res = await fetch('/api/services');
        const data = await res.json();
        if (data.success && data.services) {
          setServices(data.services);
          if (preselectedServiceId && data.services.some((s: Service) => s.id === preselectedServiceId)) {
            setSelectedServiceIds([preselectedServiceId]);
          } else if (data.services.length > 0) {
            setSelectedServiceIds([data.services[0].id]);
          }
        }
      } catch (err) {
        setErrorMessage('Failed to load salon services. Please refresh.');
      } finally {
        setIsLoadingServices(false);
      }
    }
    fetchServices();
  }, [preselectedServiceId]);

  // 2. Fetch slots and allowed days
  useEffect(() => {
    const controller = new AbortController();
    let latestRequest = 0;
    async function fetchSlots() {
      const request = ++latestRequest;
      try {
        setIsLoadingSlots(true);
        const params = new URLSearchParams();
        if (selectedDate) params.set('date', selectedDate);
        if (totalDuration > 0) params.set('duration', String(totalDuration));
        const res = await fetch(`/api/slots?${params}`, { cache: 'no-store', signal: controller.signal });
        const data = await res.json();
        if (controller.signal.aborted || request !== latestRequest) return;
        if (data.success) {
          setSlots(data.slots || []);
          setSelectedTime((time) => data.slots?.some((slot: TimeSlot) =>
            slot.start_time.slice(0, 5) === time.slice(0, 5) && !slot.is_full_for_duration &&
            !slot.is_expired && !slot.is_blocked && !slot.is_break && (slot.booked_count || 0) < slot.capacity
          ) ? time : '');
          setClosedDates(data.closedDates || []);
          if (data.closedDates?.some((closure: PublicClosure) => closure.date === selectedDate)) setSelectedTime('');
          if (!selectedDate && data.allowedDays) {
            setSelectedDate(data.allowedDays.today.dateISO);
          }
          if (data.allowedDays) {
            setAllowedDays(data.allowedDays);
          }
        } else {
          setErrorMessage((current) => current ?? data.error ?? 'Failed to load slots.');
        }
      } catch (err) {
        if (!controller.signal.aborted && request === latestRequest) {
          setErrorMessage((current) => current ?? 'Failed to load slots.');
        }
      } finally {
        if (!controller.signal.aborted && request === latestRequest) setIsLoadingSlots(false);
      }
    }
    fetchSlots();
    const refresh = () => { if (document.visibilityState === 'visible') void fetchSlots(); };
    const timer = window.setInterval(refresh, 30000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [selectedDate, totalDuration, slotRevision]);

  // Validate form before submission
  const validate = (): boolean => {
    const errors: { [key: string]: string } = {};

    if (!fullName.trim() || fullName.trim().length < 2) {
      errors.fullName = 'Please enter your full name (at least 2 letters)';
    }

    if (!phone.trim()) {
      errors.phone = 'Mobile number is required';
    } else if (!isValidIndianPhone(phone)) {
      errors.phone = 'Please enter a valid 10-digit mobile number';
    }

    if (selectedServices.length === 0) {
      errors.service = 'Please choose at least one salon service';
    }

    if (!selectedDate) {
      errors.date = 'Please choose Today or Tomorrow';
    }

    if (!selectedTime) {
      errors.time = 'Please select an available time slot';
    }

    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Handle Booking Submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitInFlight.current) return;
    setErrorMessage(null);

    if (!validate()) {
      // Scroll to first error
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    submitInFlight.current = true;
    let booked = false;
    try {
      setIsSubmitting(true);
      const res = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: fullName.trim(),
          phone: phone.trim(),
          service_ids: selectedServices.map((service) => service.id),
          appointment_date: selectedDate,
          start_time: selectedTime,
          notes: notes.trim(),
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        if (res.status === 409 && data.code === 'SLOT_FULL') {
          setSelectedTime('');
          setSlotRevision((revision) => revision + 1);
          setShowSlotConflict(true);
          return;
        }

        const message = data.error || 'Could not complete your booking. Please try another slot.';
        const diagnostics = process.env.NODE_ENV === 'development' ? data.diagnostics : undefined;
        setErrorMessage(diagnostics
          ? [
              message,
              ...(['code', 'message', 'details', 'hint'] as const).map(
                (field) => `${field} = ${diagnostics[field] ?? '—'}`
              ),
            ].join('\n')
          : message);
        if (res.status === 400 || res.status === 409) {
          if (res.status === 409) setSelectedTime('');
          setSlotRevision((revision) => revision + 1);
        }
        return;
      }

      // Success: redirect to confirmation page with booking reference and cancellation token
      const queryParams = new URLSearchParams({
        ref: data.booking.booking_reference,
        token: data.cancellationToken,
      });

      router.push(`/booking/success?${queryParams.toString()}`);
      booked = true;
    } catch (err: any) {
      setErrorMessage(err.message || 'Network error occurred. Please try again.');
    } finally {
      if (!booked) {
        submitInFlight.current = false;
        setIsSubmitting(false);
      }
    }
  };

  return (
    <div className="booking-shell appointment-page flex flex-1 flex-col">
      {/* Top Header */}
      <header className="appointment-header booking-enter">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/"
            className="w-11 h-11 shrink-0 rounded-full border border-[color:var(--booking-border)] bg-[var(--booking-muted)] text-[color:var(--booking-primary)] flex items-center justify-center hover:bg-[var(--booking-muted)] active:scale-95 transition-all"
            aria-label="Back to Home"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="booking-title">Book Appointment</h1>
            <p className="booking-label mt-2">New Fashion jone Salon</p>
          </div>
        </div>
        <div className="booking-label flex w-fit items-center gap-1.5 rounded-full border border-[color:var(--booking-border)] bg-[var(--booking-muted)] px-3 py-2">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Instant Confirmed</span>
        </div>
      </header>

      {/* Global Error Alert */}
      {errorMessage && (
        <div className="booking-alert booking-enter flex items-start gap-3">
          <AlertCircle className="w-4 h-4 text-[color:var(--booking-destructive)] shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-semibold">Booking error</p>
            <p className="mt-0.5 whitespace-pre-wrap break-words">{errorMessage}</p>
          </div>
        </div>
      )}

      <dialog
        ref={conflictDialog}
        className={styles.dialog + " booking-conflict"}
        role="alertdialog"
        aria-labelledby="slot-conflict-title"
        aria-describedby="slot-conflict-message"
        onCancel={(event) => {
          event.preventDefault();
          dismissSlotConflict();
        }}
      >
        <div className="relative px-5 pb-6 pt-8 text-center sm:px-8 sm:pb-8">
          <button
            type="button"
            aria-label="Close booking notice"
            onClick={() => dismissSlotConflict()}
            className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full text-[color:var(--booking-destructive)] transition-colors hover:bg-[var(--booking-danger-surface)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--booking-destructive)]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--booking-danger-surface)] text-[color:var(--booking-destructive)]">
            <AlertCircle className="h-7 w-7" aria-hidden="true" />
          </span>
          <h2 id="slot-conflict-title" className="booking-title mt-4">Booking Notice</h2>
          <p id="slot-conflict-message" className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-[color:var(--booking-destructive)]">
            {SLOT_CONFLICT_MESSAGE}
          </p>
          <button
            ref={chooseSlotButton}
            type="button"
            onClick={() => dismissSlotConflict(true)}
            className="booking-action booking-primary mt-6 w-full sm:w-auto"
          >
            Choose Another Slot
          </button>
        </div>
      </dialog>

      <form onSubmit={handleSubmit} className="appointment-form">
        {/* STEP 1: Customer Details */}
        <section className="booking-panel booking-enter space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="booking-heading flex items-center gap-2">
              <span className="booking-step">
                1
              </span>
              Your Contact Details
            </h2>
            <span className="text-[11px] text-[color:var(--booking-muted-foreground)]">No login required</span>
          </div>

          <div className="grid gap-4">
            {/* Full Name */}
            <div>
              <label htmlFor="fullName" className="booking-label mb-2 block">
                Full Name <span className="text-[color:var(--booking-destructive)]">*</span>
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[color:var(--booking-muted-foreground)]">
                  <User className="w-4 h-4" />
                </div>
                <input
                  id="fullName"
                  type="text"
                  placeholder="e.g. Suman Sharma"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    if (validationErrors.fullName) {
                      setValidationErrors((prev) => ({ ...prev, fullName: '' }));
                    }
                  }}
                  className={`booking-input min-w-0 w-full pl-9 pr-3 py-2.5 bg-[var(--booking-muted)] border ${
                    validationErrors.fullName ? 'border-[color:var(--booking-destructive)] focus:ring-[color:var(--booking-destructive)]' : 'border-[color:var(--booking-border)] focus:border-[color:var(--booking-primary)] focus:ring-[color:var(--booking-muted)]'
                  } rounded-xl text-sm text-[color:var(--booking-foreground)] placeholder-[color:var(--booking-muted-foreground)] focus:outline-none focus:ring-2 transition-all`}
                />
              </div>
              {validationErrors.fullName && (
                <p className="text-xs text-[color:var(--booking-destructive)] mt-1 font-medium">{validationErrors.fullName}</p>
              )}
            </div>

            {/* Mobile Number */}
            <div>
              <label htmlFor="phone" className="booking-label mb-2 block">
                Mobile Number <span className="text-[color:var(--booking-destructive)]">*</span>
              </label>
              <div className="relative flex">
                <span className="inline-flex items-center px-3 rounded-l-xl border border-r-0 border-[color:var(--booking-border)] bg-[var(--booking-muted)] text-[color:var(--booking-muted-foreground)] text-xs font-semibold">
                  +91
                </span>
                <input
                  id="phone"
                  type="tel"
                  maxLength={10}
                  placeholder="82401998015"
                  value={phone}
                  onChange={(e) => {
                    const cleaned = e.target.value.replace(/\D/g, '');
                    setPhone(cleaned);
                    if (validationErrors.phone) {
                      setValidationErrors((prev) => ({ ...prev, phone: '' }));
                    }
                  }}
                  className={`booking-input min-w-0 w-full px-3 py-2.5 bg-[var(--booking-muted)] border ${
                    validationErrors.phone ? 'border-[color:var(--booking-destructive)] focus:ring-[color:var(--booking-destructive)]' : 'border-[color:var(--booking-border)] focus:border-[color:var(--booking-primary)] focus:ring-[color:var(--booking-muted)]'
                  } rounded-r-xl text-sm text-[color:var(--booking-foreground)] placeholder-[color:var(--booking-muted-foreground)] focus:outline-none focus:ring-2 transition-all`}
                />
              </div>
              {validationErrors.phone ? (
                <p className="text-xs text-[color:var(--booking-destructive)] mt-1 font-medium">{validationErrors.phone}</p>
              ) : (
                <p className="text-xs text-[color:var(--booking-muted-foreground)] mt-1">We will send confirmation and call only for your appointment.</p>
              )}
            </div>
          </div>
        </section>

        {/* STEP 2: Service Selection */}
        <section className="booking-panel booking-enter space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="booking-heading flex items-center gap-2">
              <span className="booking-step">
                2
              </span>
              Select Salon Services
            </h2>
            <span className="text-xs font-semibold text-[color:var(--booking-primary)]">
              {selectedServices.length > 0 ? `₹${totalPrice} · ${totalDuration} mins` : ''}
            </span>
          </div>

          {isLoadingServices ? (
            <div className="py-6 flex items-center justify-center text-[color:var(--booking-primary)]">
              <Loader2 className="w-6 h-6 animate-spin" />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5">
              {services.map((service) => {
                const isSelected = selectedServiceIds.includes(service.id);
                return (
                  <button
                    type="button"
                    key={service.id}
                    aria-pressed={isSelected}
                    onClick={() => {
                      setSelectedServiceIds((ids) => ids.includes(service.id)
                        ? ids.filter((id) => id !== service.id)
                        : [...ids, service.id]);
                      if (validationErrors.service) {
                        setValidationErrors((prev) => ({ ...prev, service: '' }));
                      }
                    }}
                    className={`booking-choice gap-2 text-left p-3 rounded-xl border flex items-center justify-between ${
                      isSelected
                        ? 'booking-selected'
                        : 'bg-[var(--booking-card)] border-[color:var(--booking-border)] hover:border-[color:var(--booking-border)]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                          isSelected ? 'bg-[var(--booking-primary)] text-[color:var(--booking-primary-foreground)]' : 'bg-[var(--booking-muted)] text-[color:var(--booking-primary)]'
                        }`}
                      >
                        {service.name.toLowerCase().includes('beard') ? (
                          <Sparkles className="w-5 h-5" />
                        ) : (
                          <Scissors className="w-5 h-5" />
                        )}
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-bold text-sm text-[color:var(--booking-foreground)]">{service.name}</h3>
                          {isSelected && (
                            <span className="text-[10px] font-bold bg-[var(--booking-primary)] text-[color:var(--booking-primary-foreground)] px-2 py-0.5 rounded-full">
                              Selected
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[color:var(--booking-muted-foreground)] mt-0.5">{service.description}</p>
                        <div className="flex items-center gap-2 mt-1.5 text-xs text-[color:var(--booking-muted-foreground)] font-medium">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-[color:var(--booking-primary)]" />
                            {service.duration_minutes} mins
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="text-right pl-2">
                      <span className="text-sm font-extrabold text-[color:var(--booking-foreground)] block">₹{service.price}</span>
                      <div
                        className={`w-5 h-5 rounded-full border mt-1.5 ml-auto flex items-center justify-center ${
                          isSelected ? 'border-[color:var(--booking-primary)] bg-[var(--booking-primary)] text-[color:var(--booking-primary-foreground)]' : 'border-[color:var(--booking-border)]'
                        }`}
                      >
                        {isSelected && <CheckCircle2 className="w-4 h-4 text-[color:var(--booking-primary-foreground)]" />}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
          {validationErrors.service && (
            <p className="text-xs text-[color:var(--booking-destructive)] font-medium">{validationErrors.service}</p>
          )}
        </section>

        {/* STEP 3: STRICT TWO-DAY DATE SELECTION */}
        <section className="booking-panel booking-enter space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="booking-heading flex items-center gap-2">
              <span className="booking-step">
                3
              </span>
              Select Date (Today / Tomorrow)
            </h2>
            <span className="text-[11px] font-medium text-[color:var(--booking-primary)]">Asia/Kolkata</span>
          </div>

          {allowedDays && (
            <div className="grid grid-cols-2 gap-3">
              {/* TODAY CARD */}
              <button
                type="button"
                onClick={() => {
                  setSelectedDate(allowedDays.today.dateISO);
                  setSelectedTime(''); // reset slot when switching date
                }}
                className={`booking-choice min-w-0 p-3 rounded-xl border text-left ${
                  closedDates.some(closure => closure.date === allowedDays.today.dateISO)
                    ? 'bg-[var(--booking-danger-surface)] border-[color:var(--booking-destructive)] text-[color:var(--booking-destructive)]'
                    : selectedDate === allowedDays.today.dateISO
                    ? 'booking-choice-filled bg-[var(--booking-primary)] text-[color:var(--booking-primary-foreground)] border-[color:var(--booking-primary)]'
                    : 'bg-[var(--booking-card)] border-[color:var(--booking-border)] hover:border-[color:var(--booking-border)] text-[color:var(--booking-foreground)]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1 mb-1.5">
                  <span
                    className={`text-[10px] uppercase tracking-wider font-extrabold px-2 py-0.5 rounded-md ${
                      selectedDate === allowedDays.today.dateISO
                        ? 'bg-[var(--booking-muted)] text-[color:var(--booking-foreground)]'
                        : 'bg-[var(--booking-muted)] text-[color:var(--booking-primary)]'
                    }`}
                  >
                    TODAY
                  </span>
                  <Calendar
                    className={`w-4 h-4 ${
                      selectedDate === allowedDays.today.dateISO && !selectedClosure ? 'text-[color:var(--booking-primary-foreground)]' : 'text-[color:var(--booking-primary)]'
                    }`}
                  />
                </div>
                <div
                  className={`text-base font-extrabold ${
                    selectedDate === allowedDays.today.dateISO && !selectedClosure ? 'text-[color:var(--booking-primary-foreground)]' : 'text-[color:var(--booking-foreground)]'
                  }`}
                >
                  {allowedDays.today.dateFormatted}
                </div>
                <div
                  className={`text-xs mt-0.5 ${
                    selectedDate === allowedDays.today.dateISO && !selectedClosure ? 'text-[color:var(--booking-primary-foreground)]' : 'text-[color:var(--booking-muted-foreground)]'
                  }`}
                >
                  {closedDates.some(closure => closure.date === allowedDays.today.dateISO) ? 'Store Closed' : 'Available appointments'}
                </div>
              </button>

              {/* TOMORROW CARD */}
              <button
                type="button"
                onClick={() => {
                  setSelectedDate(allowedDays.tomorrow.dateISO);
                  setSelectedTime('');
                }}
                className={`booking-choice min-w-0 p-3 rounded-xl border text-left ${
                  closedDates.some(closure => closure.date === allowedDays.tomorrow.dateISO)
                    ? 'bg-[var(--booking-danger-surface)] border-[color:var(--booking-destructive)] text-[color:var(--booking-destructive)]'
                    : selectedDate === allowedDays.tomorrow.dateISO
                    ? 'booking-choice-filled bg-[var(--booking-primary)] text-[color:var(--booking-primary-foreground)] border-[color:var(--booking-primary)]'
                    : 'bg-[var(--booking-card)] border-[color:var(--booking-border)] hover:border-[color:var(--booking-border)] text-[color:var(--booking-foreground)]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1 mb-1.5">
                  <span
                    className={`text-[10px] uppercase tracking-wider font-extrabold px-2 py-0.5 rounded-md ${
                      selectedDate === allowedDays.tomorrow.dateISO
                        ? 'bg-[var(--booking-muted)] text-[color:var(--booking-foreground)]'
                        : 'bg-[var(--booking-muted)] text-[color:var(--booking-primary)]'
                    }`}
                  >
                    TOMORROW
                  </span>
                  <Calendar
                    className={`w-4 h-4 ${
                      selectedDate === allowedDays.tomorrow.dateISO && !selectedClosure ? 'text-[color:var(--booking-primary-foreground)]' : 'text-[color:var(--booking-primary)]'
                    }`}
                  />
                </div>
                <div
                  className={`text-base font-extrabold ${
                    selectedDate === allowedDays.tomorrow.dateISO && !selectedClosure ? 'text-[color:var(--booking-primary-foreground)]' : 'text-[color:var(--booking-foreground)]'
                  }`}
                >
                  {allowedDays.tomorrow.dateFormatted}
                </div>
                <div
                  className={`text-xs mt-0.5 ${
                    selectedDate === allowedDays.tomorrow.dateISO && !selectedClosure ? 'text-[color:var(--booking-primary-foreground)]' : 'text-[color:var(--booking-muted-foreground)]'
                  }`}
                >
                  {closedDates.some(closure => closure.date === allowedDays.tomorrow.dateISO) ? 'Store Closed' : 'Available appointments'}
                </div>
              </button>
            </div>
          )}
        </section>

        {/* STEP 4: Time Slot Selection */}
        <section className="booking-panel booking-enter space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 ref={timeSlotsHeading} tabIndex={-1} className="scroll-mt-24 booking-heading flex items-center gap-2">
              <span className="booking-step">
                4
              </span>
              Select Time Slot
            </h2>
            <span className="text-xs text-[color:var(--booking-muted-foreground)]">
              {selectedClosure ? 0 : slots.filter((s) => !s.is_expired && !s.is_blocked && !s.is_break && !s.is_full_for_duration && (s.booked_count || 0) < s.capacity).length} slots open
            </span>
          </div>

          {selectedClosure ? (
            <div className="booking-alert booking-enter space-y-1" role="status">
              <h3 className="font-bold">Salon Temporarily Closed</h3>
              {shiftDay(selectedClosure.date, 1) === selectedClosure.nextDate ?
                <p>New Fashion jone Salon is closed on {displayDay(selectedClosure.date)}.</p> :
                <p>New Fashion jone Salon is closed from {displayDay(selectedClosure.date)} through {displayDay(shiftDay(selectedClosure.nextDate, -1))}.</p>}
              {selectedClosure.notice && <p className="whitespace-pre-wrap break-words">{selectedClosure.notice}</p>}
              <p>Expected reopening {displayDay(selectedClosure.nextDate)}.</p>
              {selectedClosure.nextBookingDate ?
                <button type="button" className="min-h-10 font-bold underline" onClick={() => {
                  setSelectedDate(selectedClosure.nextBookingDate!);
                  setSelectedTime('');
                }}>Book on {displayDay(selectedClosure.nextBookingDate)}</button> :
                <p>Please check again for available appointments. Bookings open for today and tomorrow.</p>}
            </div>
          ) : isLoadingSlots ? (
            <div className="py-8 flex items-center justify-center text-[color:var(--booking-primary)]">
              <Loader2 className="w-6 h-6 animate-spin" />
            </div>
          ) : slots.length === 0 ? (
            <div className="p-6 bg-[var(--booking-muted)] rounded-2xl border border-[color:var(--booking-border)] text-center text-xs text-[color:var(--booking-muted-foreground)]">
              No slots configured for this date yet. Please contact the salon.
            </div>
          ) : (
            <div className="appointment-slots grid gap-2">
              {slots.map((slot) => {
                const isSelected = selectedTime === slot.start_time;
                const isFull = slot.is_full_for_duration || (slot.booked_count || 0) >= slot.capacity;
                const isDisabled = slot.is_expired || slot.is_blocked || slot.is_break || isFull;

                let badgeLabel = 'Available';
                let badgeClass = 'text-[color:var(--booking-muted-foreground)] bg-[var(--booking-muted)]';

                if (slot.is_expired) {
                  badgeLabel = 'Passed';
                  badgeClass = 'text-[color:var(--booking-muted-foreground)] bg-[var(--booking-muted)]';
                } else if (slot.is_blocked) {
                  badgeLabel = 'Blocked';
                  badgeClass = 'text-[color:var(--booking-destructive)] bg-[var(--booking-danger-surface)]';
                } else if (slot.is_break) {
                  badgeLabel = 'Break';
                  badgeClass = 'text-[color:var(--booking-muted-foreground)] bg-[var(--booking-muted)]';
                } else if (isFull) {
                  badgeLabel = 'Booked';
                  badgeClass = 'text-[color:var(--booking-muted-foreground)] bg-[var(--booking-muted)]';
                }

                return (
                  <button
                    type="button"
                    key={slot.id || slot.start_time}
                    disabled={isDisabled}
                    onClick={() => {
                      if (!isDisabled) {
                        setSelectedTime(slot.start_time);
                        if (validationErrors.time) {
                          setValidationErrors((prev) => ({ ...prev, time: '' }));
                        }
                      }
                    }}
                    className={`booking-choice px-1 py-2.5 rounded-xl border text-center flex flex-col items-center justify-center min-h-[64px] ${
                      isSelected
                        ? 'booking-choice-filled bg-[var(--booking-primary)] border-[color:var(--booking-primary)] text-[color:var(--booking-primary-foreground)]'
                        : isDisabled
                        ? 'bg-[var(--booking-muted)] border-[color:var(--booking-border)] text-[color:var(--booking-muted-foreground)] cursor-not-allowed'
                        : 'bg-[var(--booking-card)] border-[color:var(--booking-border)] hover:border-[color:var(--booking-ring)] text-[color:var(--booking-foreground)]'
                    }`}
                  >
                    <span className={isFull ? "text-xs font-bold line-through" : "text-xs font-bold"}>{formatTime12h(slot.start_time)}</span>
                    <span
                      className={`text-[10px] font-semibold mt-1 px-1.5 py-0.5 rounded ${
                        isSelected ? 'bg-[var(--booking-card)] text-[color:var(--booking-primary)]' : badgeClass
                      }`}
                    >
                      {badgeLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
          {validationErrors.time && (
            <p className="text-xs text-[color:var(--booking-destructive)] font-medium">{validationErrors.time}</p>
          )}
        </section>

        {/* Optional Notes */}
        <div className="booking-panel booking-enter appointment-notes">
          <label htmlFor="notes" className="booking-label mb-2 block">
            Special Requests / Notes (Optional)
          </label>
          <input
            id="notes"
            type="text"
            placeholder="e.g. skin allergy, specific styling request"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="booking-input min-w-0 w-full px-3 py-2 bg-[var(--booking-muted)] border border-[color:var(--booking-border)] rounded-xl text-xs text-[color:var(--booking-foreground)] placeholder-[color:var(--booking-muted-foreground)] focus:outline-none focus:border-[color:var(--booking-primary)]"
          />
        </div>
      </form>

      {/* Booking summary and submission */}
      <div className="appointment-summary booking-panel booking-enter">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 mb-4 text-sm">
          <div className="w-full">
            <span className="text-[color:var(--booking-muted-foreground)]">Services: </span>
            <strong className="text-[color:var(--booking-foreground)]">{selectedServices.map((service) => service.name).join(', ') || 'None'}</strong>
          </div>
          <div>
            <span className="text-[color:var(--booking-muted-foreground)]">Time: </span>
            <strong className="text-[color:var(--booking-foreground)]">
              {selectedTime ? formatTime12h(selectedTime) : 'Select a slot'}
            </strong>
          </div>
          <div className="booking-amount">
            {selectedServices.length > 0 ? `₹${totalPrice} · ${totalDuration} mins` : ''}
          </div>
        </div>

        <button
          type="button"
          ref={submitButton}
          onClick={handleSubmit}
          disabled={isSubmitting || isLoadingSlots || !!selectedClosure}
          className="booking-action booking-primary w-full"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Confirming Your Slot...</span>
            </>
          ) : (
            <>
              <CheckCircle2 className="w-4 h-4" />
              <span>Confirm Appointment</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}

export default function BookPage() {
  return (
    <Suspense
      fallback={
        <div className="booking-shell flex flex-1 items-center justify-center py-20 text-[color:var(--booking-primary)]">
          <Loader2 className="w-8 h-8 animate-spin" />
        </div>
      }
    >
      <BookPageContent />
    </Suspense>
  );
}
