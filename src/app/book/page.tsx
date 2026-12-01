'use client';

import { displayDay, shiftDay, type PublicClosure } from '@/lib/closure-dates';

import { useState, useEffect, useMemo, useRef, Suspense } from 'react';
import { flushSync } from 'react-dom';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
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
import SalonPhoto, { servicePhoto } from '@/components/SalonPhoto';
import ServicePreview from '@/components/ServicePreview';
import './appointment.css';
import '../../styles.css';
import styles from './booking-notice.module.css';

const bookingSteps = ['Services', 'Time Slot', 'Your Details'] as const;
type BookingStep = 0 | 1 | 2;
const stepCopy = [
  ['What are you in for?', 'Choose one or more services for your visit.'],
  ['When suits you?', 'Choose an available time for your appointment.'],
  ['Almost done.', 'Enter your details to confirm your appointment.'],
] as const;

function BookPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedServiceId = searchParams.get('service');

  // Form State
  const [step, setStep] = useState<BookingStep>(0);
  const [direction, setDirection] = useState<'forward' | 'back'>('forward');
  const [preview, setPreview] = useState<Service | null>(null);
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const movingStep = useRef(false);

  useEffect(() => {
    if (!movingStep.current) return;
    movingStep.current = false;
    stepHeading.current?.focus({ preventScroll: true });
    stepHeading.current?.scrollIntoView({ block: 'start' });
  }, [step]);

  function goToStep(next: BookingStep) {
    if (next === step) return;
    const nextDirection = next > step ? 'forward' : 'back';
    const update = () => {
      setDirection(nextDirection);
      setValidationErrors({});
      movingStep.current = true;
      setStep(next);
    };
    if (!document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      update();
      return;
    }
    document.documentElement.dataset.bookingTransition = nextDirection;
    const transition = document.startViewTransition(() => flushSync(update));
    void transition.finished.catch(() => undefined).finally(() => {
      delete document.documentElement.dataset.bookingTransition;
    });
  }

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
  const validationSummary = useRef<HTMLDivElement>(null);
  const focusValidationSummary = useRef(false);

  useEffect(() => {
    if (focusValidationSummary.current) {
      focusValidationSummary.current = false;
      validationSummary.current?.focus();
    }
  }, [validationErrors]);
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
    if (step !== 1 && (chooseAnotherSlot || !selectedTime)) {
      goToStep(1);
    } else if (chooseAnotherSlot) {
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

  function toggleService(id: string) {
    setSelectedServiceIds(ids => ids.includes(id) ? ids.filter(selected => selected !== id) : [...ids, id]);
    setValidationErrors(previous => previous.service ? { ...previous, service: '' } : previous);
  }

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
    if (step !== 2 || submitInFlight.current) return;
    setErrorMessage(null);

    if (!validate()) {
      focusValidationSummary.current = true;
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
          {step === 0 ? (
            <Link href="/" className="wizard-back" aria-label="Back to Home">
              <ArrowLeft size={20} aria-hidden="true" />
            </Link>
          ) : (
            <button type="button" className="wizard-back" aria-label={`Back to ${bookingSteps[step - 1]}`}
              disabled={isSubmitting} onClick={() => goToStep(step === 2 ? 1 : 0)}>
              <ArrowLeft size={20} aria-hidden="true" />
            </button>
          )}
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
      <nav className="wizard-progress" aria-label="Booking progress">
        <ol>
          {bookingSteps.map((label, index) => (
            <li key={label}>
              <button type="button" aria-current={step === index ? 'step' : undefined}
                disabled={index > step || isSubmitting} onClick={() => goToStep(index as BookingStep)}>
                <span aria-hidden="true">{index < step ? <CheckCircle2 size={17} /> : index + 1}</span>
                {label}
              </button>
            </li>
          ))}
        </ol>
      </nav>

      {/* Global Error Alert */}
      {errorMessage && (
        <div className="booking-alert wizard-notification booking-enter flex items-start gap-3" role="alert">
          <AlertCircle className="w-4 h-4 text-[color:var(--booking-destructive)] shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-semibold">Booking error</p>
            <p className="mt-0.5 whitespace-pre-wrap break-words">{errorMessage}</p>
          </div>
          <button type="button" className="wizard-dismiss" aria-label="Dismiss booking error" onClick={() => setErrorMessage(null)}><X size={18} aria-hidden="true" /></button>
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

      <form id="appointment-form" onSubmit={handleSubmit} className="appointment-form">
        {Object.values(validationErrors).some(Boolean) && (
          <div className="booking-alert booking-validation" ref={validationSummary} tabIndex={-1}>
            <h2 className="font-bold">Review your appointment details</h2>
            <ul className="mt-1">
              {Object.entries(validationErrors).map(([field, message]) => message && (
                <li key={field}><a className="underline" href={`#${field}`}>{message}</a></li>
              ))}
            </ul>
          </div>
        )}
        <div className="wizard-stage" key={step} data-direction={direction}>
          <div className="wizard-step-title">
            <h2 className="booking-title" tabIndex={-1} ref={stepHeading}>{stepCopy[step][0]}</h2>
            <p>{stepCopy[step][1]}</p>
          </div>
          {step === 0 && (
            <section className="wizard-service-grid" aria-labelledby="service">
              <h3 id="service" tabIndex={-1} className="sr-only">Salon services</h3>
              {isLoadingServices && <p role="status">Loading salon services...</p>}
              {services.map(service => {
                const selected = selectedServiceIds.includes(service.id);
                return (
                  <article className="wizard-service" data-selected={selected} data-photo={servicePhoto(service.name)} key={service.id}>
                    <button type="button" onClick={event => { event.currentTarget.focus(); setPreview(service); }} className="wizard-service-photo" aria-label={`Preview ${service.name}`}>
                      <SalonPhoto photo={servicePhoto(service.name)} />
                    </button>
                    <div className="wizard-service-copy">
                      <h3>{service.name}</h3>
                      <p>{service.description}</p>
                      <p className="wizard-service-meta"><strong className="salon-price">&#8377;{service.price}</strong><span>{service.duration_minutes} min</span></p>
                      <button type="button" className="booking-action booking-secondary w-full wizard-select"
                        aria-pressed={selected} aria-label={`${selected ? 'Deselect' : 'Select'} ${service.name}`} onClick={() => toggleService(service.id)}>
                        {selected && <CheckCircle2 size={17} aria-hidden="true" />}{selected ? 'Selected' : 'Select service'}
                      </button>
                    </div>
                  </article>
                );
              })}
              {validationErrors.service && <p>{validationErrors.service}</p>}
            </section>
          )}
          {step === 1 && (
            <div className="wizard-time-grid">
              <p className="wizard-time-summary">{selectedServices.map(service => service.name).join(', ')} / {totalDuration} min</p>
              {/* STEP 3: STRICT TWO-DAY DATE SELECTION */}
              <section className="booking-panel booking-enter space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 id="date" tabIndex={-1} className="booking-heading flex items-center gap-2">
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
                      aria-pressed={selectedDate === allowedDays.today.dateISO}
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
                      aria-pressed={selectedDate === allowedDays.tomorrow.dateISO}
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
                  <h2 id="time" ref={timeSlotsHeading} tabIndex={-1} className="scroll-mt-24 booking-heading flex items-center gap-2">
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
                  <div className="py-2">
                    <div className="wizard-slot-skeleton" role="status" aria-label="Loading availability">{Array.from({ length: 6 }, (_, index) => <span key={index} />)}</div>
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
                      let badgeClass = 'appointment-slot-available';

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
                          aria-pressed={isSelected}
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
                              badgeClass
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

            </div>
          )}
          {step === 2 && (
            <div className="wizard-details-grid">
              <div className="wizard-details-inputs">
                {/* Customer details */}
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
                          autoComplete="name"
                          aria-invalid={Boolean(validationErrors.fullName)}
                          aria-describedby={validationErrors.fullName ? 'fullName-error' : undefined}
                          type="text"
                          placeholder="e.g. Suman Pramanik"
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
                        <p id="fullName-error" className="text-xs text-[color:var(--booking-destructive)] mt-1 font-medium">{validationErrors.fullName}</p>
                      )}
                    </div>

                    {/* Mobile Number */}
                    <div>
                      <label htmlFor="phone" className="booking-label mb-2 block">
                        Mobile Number <span className="text-[color:var(--booking-destructive)]">*</span>
                      </label>
                      <div className="relative flex">
                        <span className="inline-flex shrink-0 items-center whitespace-nowrap px-3 rounded-l-xl border border-r-0 border-[color:var(--booking-border)] bg-[var(--booking-muted)] text-[color:var(--booking-muted-foreground)] text-xs font-semibold">
                          +91
                        </span>
                        <input
                          id="phone"
                          autoComplete="tel-national"
                          inputMode="numeric"
                          aria-invalid={Boolean(validationErrors.phone)}
                          aria-describedby={validationErrors.phone ? 'phone-error' : undefined}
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
                        <p id="phone-error" className="text-xs text-[color:var(--booking-destructive)] mt-1 font-medium">{validationErrors.phone}</p>
                      ) : (
                        <p className="text-xs text-[color:var(--booking-muted-foreground)] mt-1">We will send confirmation and call only for your appointment.</p>
                      )}
                    </div>
                  </div>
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
              </div>
              <section className="booking-panel wizard-review" aria-labelledby="wizard-review-title">
                <div className="wizard-review-heading"><h3 id="wizard-review-title" className="booking-heading">Your appointment</h3><button type="button" disabled={isSubmitting} onClick={() => goToStep(0)}>Edit services</button></div>
                <ul>
                  {selectedServices.map(service => (
                    <li key={service.id}><SalonPhoto photo={servicePhoto(service.name)} decorative /><span>{service.name}</span><strong className="salon-price">&#8377;{service.price}</strong></li>
                  ))}
                </ul>
                <div className="wizard-review-heading">
                  <span>{selectedDate ? displayDay(selectedDate) : 'Select a date'}{selectedTime && ` / ${formatTime12h(selectedTime)}`} / {totalDuration} min</span>
                  <button type="button" disabled={isSubmitting} onClick={() => goToStep(1)}>Edit time</button>
                </div>
                <div className="wizard-review-heading"><span>Pay at Salon</span><strong className="salon-price">&#8377;{totalPrice}</strong></div>
              </section>
            </div>
          )}
        </div>
      </form>

      <ServicePreview service={preview} onClose={() => setPreview(null)}>
        {preview && <button type="button" className="booking-action booking-primary w-full" onClick={() => toggleService(preview.id)}>
          {selectedServiceIds.includes(preview.id) ? 'Remove from booking' : 'Add to booking'}
        </button>}
      </ServicePreview>

      <div className="wizard-bar">
        {step < 2 && (
          <div className="wizard-bar-summary">
            <span>{step === 0
              ? `${selectedServices.length} selected / ${totalDuration} min`
              : [selectedDate && displayDay(selectedDate), selectedTime && formatTime12h(selectedTime)].filter(Boolean).join(' / ') || 'Select a time'}</span>
            <strong className="salon-price" aria-live="polite">&#8377;{totalPrice}</strong>
          </div>
        )}
        <div className="wizard-bar-actions">
          {step === 1 && <button type="button" className="booking-action booking-secondary" onClick={() => goToStep(0)}>Back</button>}
          {step < 2 ? (
            <button type="button" className="booking-action booking-primary"
              disabled={step === 0 ? selectedServices.length === 0 : !selectedDate || !selectedTime || isLoadingSlots || Boolean(selectedClosure)}
              onClick={() => goToStep(step === 0 ? 1 : 2)}>
              {step === 0 ? 'Continue to Select Slot' : 'Continue to Your Details'}
            </button>
          ) : (
            <button
              type="submit"
              form="appointment-form"
              ref={submitButton}
              disabled={isSubmitting || isLoadingSlots || !!selectedClosure || !selectedTime}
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
          )}
        </div>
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
