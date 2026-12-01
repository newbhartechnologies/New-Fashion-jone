'use client';

import Link from 'next/link';
import { ArrowLeft, CalendarX, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { closureReasons, dateSpan, displayDay, nextOpenDay, shiftDay, type ClosureGroup,
  type ClosurePreview, type SalonStatus, type Selection } from '@/lib/closure-dates';
import { formatDateISO, formatTime12h } from '@/lib/timezone';

const card = 'rounded-2xl border border-brand-100 bg-white p-4 shadow-sm space-y-3';
const button = 'min-h-10 rounded-xl bg-brand-50 px-3 text-xs font-bold text-brand-800 hover:bg-brand-100 disabled:opacity-40 transition-colors';
const field = 'w-full rounded-xl border border-brand-200 bg-white px-3 py-2 text-sm';
const danger = 'min-h-11 rounded-xl bg-red-700 px-4 text-sm font-bold text-white hover:bg-red-800 disabled:opacity-45 transition-colors';
const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const monthFormat = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const modes = { single: 'Single', multiple: 'Multiple', range: 'Date Range' };

function activeDates(group: ClosureGroup, today: string) {
  return group.dates.filter(day => day.is_active && day.closure_date >= today).map(day => day.closure_date);
}

function groupStatus(group: ClosureGroup, today: string) {
  const upcoming = activeDates(group, today);
  if (upcoming.includes(today)) return 'Active';
  if (upcoming.length) return 'Upcoming';
  return group.dates.some(day => day.is_active) ? 'Completed' : 'Reopened';
}

function dateSummary(dates: string[], range = false) {
  return range && dates.length > 1 ? [dates[0], dates[dates.length - 1]].map(displayDay).join(' – ')
    : dates.map(displayDay).join(', ');
}

function Modal({ title, onClose, busy, children }: {
  title: string; onClose: () => void; busy?: boolean; children: React.ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return (
    <dialog ref={dialog} aria-labelledby="closure-dialog-title" onCancel={event => {
      event.preventDefault();
      if (!busy) onClose();
    }} className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-auto rounded-3xl bg-white p-5 text-brand-900 shadow-elevated backdrop:bg-brand-950/60">
      <div className="space-y-4">
        <h2 id="closure-dialog-title" className="text-lg font-black">{title}</h2>
        {children}
      </div>
    </dialog>
  );
}

export default function StoreClosuresPage() {
  const [today, setToday] = useState(() => formatDateISO(new Date()));
  const [month, setMonth] = useState(today.slice(0, 7) + '-01');
  const [groups, setGroups] = useState<ClosureGroup[]>([]);
  const [status, setStatus] = useState<SalonStatus>();
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<Selection>('single');
  const [dates, setDates] = useState<string[]>([]);
  const [anchor, setAnchor] = useState<string>();
  const [reason, setReason] = useState('');
  const [custom, setCustom] = useState('');
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState<ClosureGroup>();
  const [details, setDetails] = useState<ClosureGroup>();
  const [reopening, setReopening] = useState<ClosureGroup>();
  const [reopenDates, setReopenDates] = useState<string[]>([]);
  const [preview, setPreview] = useState<ClosurePreview>();
  const [reviewedDates, setReviewedDates] = useState<string>();
  const [previewError, setPreviewError] = useState('');
  const [dialogError, setDialogError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [reopenConfirm, setReopenConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [requestId, setRequestId] = useState('');
  const [search, setSearch] = useState('');
  const [filterMonth, setFilterMonth] = useState('');
  const [filterYear, setFilterYear] = useState('');
  const [historyPage, setHistoryPage] = useState(0);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const form = useRef<HTMLElement>(null);

  async function load() {
    setLoading(true);
    try {
      const data = await fetch('/api/store-closures', { cache: 'no-store' }).then(result => result.json());
      if (!data.success) throw new Error(data.error);
      setGroups(data.groups);
      setStatus(data.status);
      setToday(data.status.today);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Failed to load store closures.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  const closed = new Set(groups.flatMap(group => group.dates.filter(day => day.is_active).map(day => day.closure_date)));
  const historical = new Set(groups.flatMap(group => group.dates.map(day => day.closure_date)));
  const editingDates = editing ? activeDates(editing, today) : [];
  const addedKey = dates.filter(date => !editingDates.includes(date)).join(',');
  const needsPreview = dates.length > 0;
  const validPreview = needsPreview && reviewedDates === addedKey ? preview : undefined;
  useEffect(() => {
    if (!needsPreview) return;
    const controller = new AbortController();
    fetch('/api/store-closures/preview', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dates: addedKey ? addedKey.split(',') : [] }), signal: controller.signal,
    }).then(response => response.json()).then(data => {
      if (controller.signal.aborted) return;
      if (!data.success) throw new Error(data.error);
      setPreview(data.preview);
      setReviewedDates(addedKey);
      setPreviewError('');
    }).catch(failure => {
      if (!controller.signal.aborted) setPreviewError(failure.message || 'Failed to preview appointments.');
    });
    return () => controller.abort();
  }, [addedKey, needsPreview, dates]);

  function chooseDate(date: string) {
    setReviewedDates(undefined);
    setPreviewError('');
    if (mode === 'single') setDates(dates.includes(date) ? [] : [date]);
    if (mode === 'multiple') {
      if (dates.length === 366 && !dates.includes(date)) {
        setReviewedDates(addedKey);
        setError('Select up to 366 days per closure.');
        return;
      }
      setDates(dates.includes(date) ? dates.filter(day => day !== date) : [...dates, date].sort());
    }
    if (mode === 'range') {
      if (!anchor) {
        setDates([date]);
        setAnchor(date);
        return;
      }
      const range = dateSpan(anchor, date);
      if (!range.length || range.some(day => closed.has(day) && !editingDates.includes(day))) {
        setReviewedDates(addedKey);
        setError('Choose a range of up to 366 days without an existing closure.');
        return;
      }
      setDates(range);
      setAnchor(undefined);
    }
  }

  function startEdit(group?: ClosureGroup) {
    const current = group ? activeDates(group, today) : [];
    const listedReason = group && closureReasons.includes(group.reason) && group.reason !== 'Other';
    setEditing(group);
    setMode(group ? group.selection_type === 'range' &&
      dateSpan(current[0], current[current.length - 1]).length !== current.length ? 'multiple' : group.selection_type : 'single');
    setDates(current);
    setAnchor(undefined);
    setReason(group ? listedReason ? group.reason : 'Other' : '');
    setCustom(group && !listedReason ? group.reason : '');
    setNotice(group?.customer_notice ?? '');
    setMonth((current[0] || today).slice(0, 7) + '-01');
    setReviewedDates(undefined);
    setPreviewError('');
    form.current?.scrollIntoView({ behavior: 'smooth' });
  }

  async function submit(group?: ClosureGroup) {
    if (busy || (!group && !validPreview)) return;
    setBusy(true);
    setDialogError('');
    const id = group?.id ?? editing?.id ?? requestId;
    const url = group ? '/api/store-closures/reopen' : editing ? '/api/store-closures/' + id : '/api/store-closures';
    try {
      const response = await fetch(url, {
        method: !group && editing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id, requestId, version: (group ?? editing)?.updated_at,
          dates: group ? reopenDates : dates, selection: mode,
          reason: reason === 'Other' ? custom : reason, notice, token: group ? undefined : validPreview?.token,
        }),
      });
      const data = await response.json();
      if (data.code === 'PREVIEW_CHANGED') {
        setPreview(data.preview);
        setDialogError(data.error);
        return;
      }
      if (!data.success) throw new Error(data.error);
      setMessage(group ? 'Selected dates reopened.' : editing ? 'Closure updated.' : 'Store closure scheduled.');
      setError('');
      setConfirming(false);
      setReopening(undefined);
      setReopenConfirm(false);
      if (!group) {
        setEditing(undefined);
        setDates([]);
        setReason('');
        setCustom('');
        setNotice('');
        setAnchor(undefined);
      }
      await load();
    } catch (failure) {
      setDialogError(failure instanceof Error ? failure.message : 'The closure could not be saved.');
    } finally {
      setBusy(false);
    }
  }

  const monthStart = new Date(month + 'T12:00:00Z');
  const nextMonth = new Date(monthStart);
  nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
  const monthDays = dateSpan(month, shiftDay(nextMonth.toISOString().slice(0, 10), -1));
  const upcoming = groups.filter(group => activeDates(group, today).length);
  const history = groups.filter(group =>
    [group.reason, group.customer_notice, groupStatus(group, today), ...group.dates.map(day => displayDay(day.closure_date))]
      .some(value => value?.toLowerCase().includes(search.toLowerCase().trim())) &&
    group.dates.some(({ closure_date: day }) => (!filterMonth || day.slice(5, 7) === filterMonth) && (!filterYear || day.slice(0, 4) === filterYear)));
  const years = [...new Set(groups.flatMap(group => group.dates.map(day => day.closure_date.slice(0, 4))))].sort().reverse();
  const cancelled = groups.reduce((sum, group) => sum + group.dates.reduce((count, day) => count + day.cancelled_count, 0), 0);
  const chosenReason = reason === 'Other' ? custom.trim() : reason;
  const selectionClosed = new Set([...closed].filter(day => !editingDates.includes(day)).concat(dates));

  return (
    <div className="pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-brand-900">
      <header className="border-b border-brand-100 bg-white px-5 py-5">
        <Link href="/admin/more" className="inline-flex min-h-10 items-center gap-2 text-xs font-bold text-brand-700">
          <ArrowLeft size={16} /> Admin Settings &amp; Tools
        </Link>
        <h1 className="text-xl font-black">Store Closures</h1>
        <p className="text-xs text-gray-600">Manage salon holidays and temporary closing dates.</p>
      </header>
      <div className="admin-closures grid gap-4 px-4 pt-4 sm:px-5">
        {message && <p role="status" className="rounded-xl bg-green-50 p-3 text-sm text-green-800">{message}</p>}
        {error && <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}{' '}
          <button className="underline" onClick={() => { setError(''); void load(); }}>Refresh</button></div>}
        {status ? <section className={card} aria-label="Current salon status">
          <h2 className="flex items-center gap-2 font-black">
            <span className={'size-2.5 rounded-full ' + (status.open ? 'bg-green-600' : 'bg-red-600')} />
            Salon {status.open ? 'Open' : 'Closed'}
          </h2>
          <dl className="grid grid-cols-2 gap-3 text-xs">
            <div><dt>Next scheduled closure</dt><dd className="font-bold">{displayDay(status.nextClosure)}</dd></div>
            <div><dt>Next opening date</dt><dd className="font-bold">{displayDay(status.nextOpening)}</dd></div>
            <div><dt>Upcoming closed days</dt><dd className="font-bold">{status.upcomingDays}</dd></div>
            <div><dt>Bookings cancelled by closures</dt><dd className="font-bold">{cancelled}</dd></div>
          </dl>
        </section> : loading && <div aria-label="Loading salon status" className="h-32 animate-pulse rounded-2xl bg-brand-100" />}

        <section ref={form} className={card + ' admin-closure-calendar'}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-black">{editing ? 'Edit Closure' : 'Closing Date Calendar'}</h2>
            {editing && <button className={button} onClick={() => startEdit()}>Cancel edit</button>}
          </div>
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-brand-50 p-1" aria-label="Selection mode">
            {(Object.keys(modes) as Selection[]).map(key => <button key={key} aria-pressed={key === mode}
              className={button + (key === mode ? ' bg-white shadow-sm' : '')}
              onClick={() => { if (key !== mode) { setMode(key); setDates([]); setAnchor(undefined); setReviewedDates(undefined); } }}>
              {modes[key]}</button>)}
          </div>
          <div className="flex items-center justify-between gap-2">
            <button className={button} aria-label="Previous month" onClick={() => setMonth(shiftDay(month, -1).slice(0, 7) + '-01')}>
              <ChevronLeft size={18} /></button>
            <h3 aria-live="polite" className="font-extrabold">{monthFormat.format(monthStart)}</h3>
            <button className={button} aria-label="Next month" onClick={() => setMonth(nextMonth.toISOString().slice(0, 10))}>
              <ChevronRight size={18} /></button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-xs">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => <span key={day} className="py-1 font-bold text-gray-600">{day}</span>)}
            {Array.from({ length: monthStart.getUTCDay() }, (_, index) => <span key={index} />)}
            {monthDays.map(day => {
              const selected = dates.includes(day);
              const confirmed = closed.has(day);
              const unavailable = day < today || day > shiftDay(today, 3660) || (confirmed && !editingDates.includes(day));
              return <button key={day} type="button" aria-pressed={selected} aria-current={day === today ? 'date' : undefined}
                aria-label={displayDay(day) + (confirmed ? ', store closed' : historical.has(day) ? ', reopened' : '')}
                disabled={unavailable || !status}
                onClick={() => chooseDate(day)}
                className={'min-h-10 rounded-lg font-bold transition-colors focus-visible:outline-blue-600 ' +
                  (selected ? 'bg-red-100 text-red-900 ' : confirmed ? 'bg-red-800 text-white ' :
                    unavailable ? 'bg-gray-50 text-gray-400 ' : 'bg-brand-50 hover:bg-brand-100 ') +
                  (!confirmed && historical.has(day) ? 'border border-red-200 ' : '') +
                  (day === today ? 'ring-2 ring-inset ring-blue-600' : '')}>
                {Number(day.slice(-2))}
              </button>;
            })}
          </div>
          <div className="flex flex-wrap gap-2">
            <button className={button} onClick={() => setMonth(today.slice(0, 7) + '-01')}>Today</button>
            <button className={button} disabled={!dates.length} onClick={() => { setDates([]); setAnchor(undefined); setReviewedDates(undefined); }}>Clear selection</button>
          </div>
          <div className="flex flex-wrap gap-2 text-[11px]" aria-label="Calendar legend">
            <span className="rounded bg-brand-50 px-1.5">Available</span><span className="rounded bg-red-100 px-1.5 text-red-900">Selected</span>
            <span className="rounded bg-red-800 px-1.5 text-white">Closed</span><span className="rounded px-1.5 ring-1 ring-blue-600">Today</span>
            <span className="rounded bg-gray-50 px-1.5 text-gray-500">Past</span>
          </div>
          <div className="space-y-1 rounded-xl bg-brand-50 p-3 text-xs" aria-live="polite">
            <p className="font-bold">{dates.length} selected {dates.length === 1 ? 'day' : 'days'}</p>
            {anchor && <p>Choose the other end of the range.</p>}
            {dates.length > 0 && <p className="max-h-20 overflow-auto">{dateSummary(dates, mode === 'range')}</p>}
            {dates.length > 0 && <p>Expected reopening {displayDay(nextOpenDay(shiftDay(dates[dates.length - 1], 1), selectionClosed))}</p>}
          </div>
          <label className="block space-y-1 text-xs font-bold">Closing reason
            <select className={field} value={reason} onChange={event => setReason(event.target.value)}>
              <option value="">Choose a reason</option>{closureReasons.map(value => <option key={value}>{value}</option>)}
            </select>
          </label>
          {reason === 'Other' && <label className="block space-y-1 text-xs font-bold">Custom reason
            <input className={field} maxLength={160} value={custom} onChange={event => setCustom(event.target.value)} />
          </label>}
          <label className="block space-y-1 text-xs font-bold">Customer notice (optional)
            <textarea className={field} rows={3} maxLength={1000} value={notice} onChange={event => setNotice(event.target.value)} />
          </label>
          <h3 className="text-sm font-extrabold">Affected Bookings{editing ? ' on Added Dates' : ''}</h3>
          {previewError ? <p role="alert" className="text-xs text-red-700">{previewError}</p> : !needsPreview ?
            <p className="text-xs text-gray-600">Select dates to preview appointments.</p> : !validPreview ?
            <div className="h-14 animate-pulse rounded-xl bg-brand-100" aria-label="Loading affected bookings" /> :
            <div className="space-y-2 text-xs">
              <dl className="grid grid-cols-2 gap-2 rounded-xl bg-brand-50 p-3">
                <div><dt>Existing bookings</dt><dd className="font-bold">{validPreview.total}</dd></div>
                <div><dt>To be cancelled</dt><dd className="font-bold text-red-700">{validPreview.active}</dd></div>
                <div><dt>Completed</dt><dd className="font-bold">{validPreview.completed}</dd></div>
                <div><dt>Previously cancelled</dt><dd className="font-bold">{validPreview.cancelled}</dd></div>
                <div><dt>Estimated affected value</dt><dd className="font-bold">{currency.format(validPreview.value)}</dd></div>
              </dl>
              <ul className="max-h-64 divide-y divide-brand-100 overflow-auto">
                {validPreview.bookings.map(booking => <li key={booking.id} className="py-2">
                  <p className="font-bold">{booking.customer} · {displayDay(booking.date)} · {formatTime12h(booking.time)}</p>
                  <p>{booking.service} · {currency.format(booking.amount)} · <span className="capitalize">{booking.status.replace('_', ' ')}</span></p>
                </li>)}
              </ul>
            </div>}
          <button className={danger + ' w-full'} disabled={!validPreview || !!anchor || !chosenReason || busy}
            onClick={() => { setDialogError(''); setRequestId(crypto.randomUUID()); setConfirming(true); }}>
            {editing ? 'Review Changes' : 'Close Store'}
          </button>
        </section>

        <section className={card}>
          <div className="flex items-center justify-between gap-2"><h2 className="font-black">Upcoming Closures</h2>
            <button className={button} onClick={() => startEdit()}>Schedule Closure</button></div>
          {!loading && upcoming.length === 0 && <p className="text-xs text-gray-600">No upcoming store closures scheduled.</p>}
          {upcoming.map(group => {
            const current = activeDates(group, today);
            const contiguous = dateSpan(current[0], current[current.length - 1]).length === current.length;
            return <article key={group.id} className="space-y-2 rounded-xl border border-brand-100 p-3 text-xs">
              <div className="flex items-start justify-between gap-2">
                <h3 className="flex items-center gap-2 text-sm font-bold"><CalendarX size={16} className="text-red-700" />{group.reason}</h3>
                <span className="rounded bg-red-50 px-2 py-1 font-bold text-red-800">{groupStatus(group, today)}</span>
              </div>
              <p>{dateSummary(current, contiguous)}</p>
              <p>{current.length} days · {group.dates.reduce((sum, day) => sum + day.cancelled_count, 0)} cancelled bookings</p>
              <p>Reopening {displayDay(nextOpenDay(shiftDay(current[current.length - 1], 1), closed))}</p>
              <div className="flex flex-wrap gap-2">
                <button className={button} onClick={() => setDetails(group)}>View Details</button>
                <button className={button} onClick={() => startEdit(group)}>Edit</button>
                <button className={button} onClick={() => {
                  setDialogError(''); setReopening(group); setReopenDates(current); setReopenConfirm(false); setRequestId(crypto.randomUUID());
                }}>Reopen</button>
              </div>
            </article>;
          })}
        </section>

        <section className={card}>
          <h2 className="font-black">Closure History</h2>
          <input aria-label="Search closure history" className={field} type="search" placeholder="Search by reason, status or date"
            value={search} onChange={event => { setSearch(event.target.value); setHistoryPage(0); }} />
          <div className="grid grid-cols-2 gap-2">
            <select aria-label="Month" className={field} value={filterMonth} onChange={event => { setFilterMonth(event.target.value); setHistoryPage(0); }}>
              <option value="">All months</option>
              {Array.from({ length: 12 }, (_, index) => <option key={index} value={String(index + 1).padStart(2, '0')}>
                {new Intl.DateTimeFormat('en-IN', { month: 'long', timeZone: 'UTC' }).format(Date.UTC(2000, index))}
              </option>)}
            </select>
            <select aria-label="Year" className={field} value={filterYear} onChange={event => { setFilterYear(event.target.value); setHistoryPage(0); }}>
              <option value="">All years</option>{years.map(year => <option key={year}>{year}</option>)}
            </select>
          </div>
          {!loading && history.length === 0 && <p className="text-xs text-gray-600">No closure records match your filters.</p>}
          {history.slice(historyPage * 8, historyPage * 8 + 8).map(group => <button key={group.id} onClick={() => setDetails(group)}
            className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-brand-100 px-3 py-2 text-left text-xs hover:bg-brand-50">
            <span className="flex-1"><strong>{group.reason}</strong><br />{displayDay(group.dates[0]?.closure_date)} · {groupStatus(group, today)}</span>
            <ChevronRight size={16} />
          </button>)}
          {history.length > 8 && <div className="flex items-center justify-between text-xs">
            <button className={button} disabled={!historyPage} onClick={() => setHistoryPage(historyPage - 1)}>Previous</button>
            Page {historyPage + 1} of {Math.ceil(history.length / 8)}
            <button className={button} disabled={(historyPage + 1) * 8 >= history.length} onClick={() => setHistoryPage(historyPage + 1)}>Next</button>
          </div>}
        </section>
      </div>

      {confirming && validPreview && <Modal title={editing ? 'Confirm Closure Changes' : 'Confirm Store Closure'} busy={busy} onClose={() => setConfirming(false)}>
        <div className="space-y-2 text-sm">
          <p className="max-h-20 overflow-auto">Closing dates: {dateSummary(dates, mode === 'range')}</p>
          <p>Total closing days: {dates.length}</p>
          <p>{validPreview.active} active appointments will be cancelled. New bookings will be blocked on closed dates. Completed appointments will remain unchanged.</p>
          {editing && <p>{editingDates.filter(day => !dates.includes(day)).length} dates will reopen. Cancelled appointments will remain cancelled.</p>}
        </div>
        {dialogError && <p role="alert" className="text-sm text-red-700">{dialogError}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button autoFocus className={button} disabled={busy} onClick={() => setConfirming(false)}>Go Back</button>
          <button className={danger} disabled={busy} onClick={() => void submit()}>{busy ? <Loader2 className="animate-spin" aria-label="Saving" /> : editing ? 'Confirm Changes' : 'Confirm & Close Store'}</button>
        </div>
      </Modal>}

      {reopening && <Modal title={reopenConfirm ? 'Confirm Reopening' : 'Reopen Store'} busy={busy} onClose={() => setReopening(undefined)}>
        {reopenConfirm ? <p className="text-sm">Reopen {reopenDates.length} selected {reopenDates.length === 1 ? 'date' : 'dates'}? Cancelled appointments will remain cancelled.</p> :
          <div className="space-y-2">
            <p className="text-sm">Select the dates to reopen.</p>
            <button className={button} onClick={() => setReopenDates(activeDates(reopening, today))}>Select all</button>{' '}
            <button className={button} onClick={() => setReopenDates([])}>Clear</button>
            <div className="grid max-h-56 grid-cols-2 overflow-auto">
              {activeDates(reopening, today).map(day => <label key={day} className="flex min-h-10 items-center gap-2 text-xs">
                <input type="checkbox" checked={reopenDates.includes(day)} onChange={event => setReopenDates(event.target.checked ?
                  [...reopenDates, day].sort() : reopenDates.filter(date => date !== day))} />{displayDay(day)}</label>)}
            </div>
          </div>}
        {dialogError && <p role="alert" className="text-sm text-red-700">{dialogError}</p>}
        <div className="flex justify-end gap-2">
          <button autoFocus className={button} disabled={busy} onClick={() => reopenConfirm ? setReopenConfirm(false) : setReopening(undefined)}>{reopenConfirm ? 'Go Back' : 'Cancel'}</button>
          <button className={danger} disabled={!reopenDates.length || busy} onClick={() => reopenConfirm ? void submit(reopening) : setReopenConfirm(true)}>
            {busy ? <Loader2 className="animate-spin" aria-label="Reopening" /> : reopenConfirm ? 'Confirm Reopening' : 'Review Dates'}
          </button>
        </div>
      </Modal>}

      {details && <Modal title={details.reason} onClose={() => setDetails(undefined)}>
        <dl className="space-y-2 text-sm">
          <div><dt className="font-bold">Status</dt><dd>{groupStatus(details, today)}</dd></div>
          <div><dt className="font-bold">Customer notice</dt><dd className="whitespace-pre-wrap">{details.customer_notice || 'No public notice'}</dd></div>
          <div><dt className="font-bold">Created</dt><dd>{displayDay(formatDateISO(new Date(details.created_at)))}</dd></div>
          <div><dt className="font-bold">Created by</dt><dd className="break-all text-xs">Administrator · {details.created_by}</dd></div>
          <div><dt className="font-bold">Historical closing days</dt><dd>{new Set(details.dates.map(day => day.closure_date)).size}</dd></div>
          <div><dt className="font-bold">Affected appointments</dt><dd>{details.dates.reduce((sum, day) => sum + day.affected_count, 0)}</dd></div>
          <div><dt className="font-bold">Cancelled appointments</dt><dd>{details.dates.reduce((sum, day) => sum + day.cancelled_count, 0)}</dd></div>
        </dl>
        <ul className="max-h-36 divide-y divide-brand-100 overflow-auto text-xs">
          {details.dates.map(day => <li key={day.id} className="py-2">
            {displayDay(day.closure_date)} · {day.reopened_at ? 'Reopened ' + displayDay(formatDateISO(new Date(day.reopened_at))) : 'Closed'}
          </li>)}
        </ul>
        <button autoFocus className={button} onClick={() => setDetails(undefined)}>Done</button>
      </Modal>}
    </div>
  );
}
