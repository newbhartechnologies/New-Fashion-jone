'use client';

import { useEffect, useRef, useState } from 'react';
import { Gift, Plus, X } from 'lucide-react';
import { OfferCard } from '@/components/Offers';
import { salonPhotos, servicePhoto } from '@/components/SalonPhoto';
import { displayDefaults, isCombo, isPercentage, money, offerPrice, offerStatus, settingsDefaults,
  type Offer, type OfferSettings, type PublicOffer } from '@/lib/offers';
import { serviceCategory } from '@/lib/service-catalogue';
import type { Service } from '@/types';

type Redemption = { booking_reference: string; redeemed_at: string; status: string | null; discount_amount: number };
type Report = { bookings: number; completed: number; discount: number; revenue: number;
  counts: Record<string, number>; top: string | null; combo: string | null; records: Redemption[] };
type Dashboard = { offers: Offer[]; services: Service[]; settings: OfferSettings; report: Report | null; reportNotice?: string | null; now: number };
const endpoint = '/api/admin/offers';
const kinds = { percentage: 'Percentage discount', fixed: 'Fixed amount discount', package: 'Fixed-price combo', combo_percentage: 'Percentage combo' };
const themes = { standard: 'Standard', festival: 'Festival', weekday: 'Weekday', flash: 'Flash sale', first: 'First booking' };
const displays: Record<keyof typeof displayDefaults, string> = {
  featured: 'Featured offer', homepage: 'Homepage section', page: 'Offers page', services: 'Service cards',
  booking: 'Booking page', floating: 'Floating offer button', hero: 'Hero offer indicator', countdown: 'Countdown timer',
  glow: 'Green glow', shine: 'Badge shine', notify: 'Offer applied notification', original: 'Original price', savings: 'Customer savings',
};
const globalToggles = { enabled: 'Offers system', homepage: 'Homepage section', nav: 'Navbar link', floating: 'Floating button',
  hero: 'Hero indicator', glow: 'Offer animations', countdown: 'Countdown timers', notify: 'Offer applied notifications' } as const;
const ist = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });
const localDateTime = (value: string | null) => value ? new Date(Date.parse(value) + 330 * 60000).toISOString().slice(0, 16) : '';
const isoDateTime = (value: string) => value ? new Date(value + ':00+05:30').toISOString() : '';
const blank = (): Offer => ({
  id: '', title: '', description: '', details: '', image_url: '', label: '', theme: 'standard', kind: 'percentage', value: 1000,
  coupon: null, starts_at: new Date(Math.floor(Date.now() / 60000) * 60000).toISOString(), ends_at: null, basis: 'appointment',
  weekdays: [], hour_start: null, hour_end: null, state: 'draft', priority: 0, max_uses: null, max_per_customer: null,
  first_only: false, minimum: 0, cap: null, stack: false, display: { ...displayDefaults }, service_ids: [],
});
function asPublic(offer: Offer, services: Service[]): PublicOffer {
  const { coupon, max_uses, max_per_customer, ...fields } = offer;
  return { ...fields, services: services.filter(service => offer.service_ids.includes(service.id)),
    conditional: Boolean(coupon || offer.first_only || offer.theme === 'first' || max_per_customer || offer.weekdays.length || offer.hour_start || offer.minimum) };
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return <label className="offer-admin-check"><input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} />{label}</label>;
}

function OfferEditor({ offer, services, update, close, save, preview, busy, settings, now }: {
  offer: Offer; services: Service[]; update: (offer: Offer) => void; close: () => void;
  save: (offer: Offer) => void; preview: () => void; busy: boolean; settings: OfferSettings; now: number;
}) {
  const [couponMode, setCouponMode] = useState(offer.coupon !== null);
  const [category, setCategory] = useState('');
  const [noExpiry, setNoExpiry] = useState(!offer.ends_at);
  const [end, setEnd] = useState(localDateTime(offer.ends_at));
  const [start, setStart] = useState(localDateTime(offer.starts_at));
  const [amount, setAmount] = useState(String(offer.value / 100));
  const [minimum, setMinimum] = useState(offer.minimum ? String(offer.minimum / 100) : '');
  const [cap, setCap] = useState(offer.cap ? String(offer.cap / 100) : '');
  const set = <K extends keyof Offer>(key: K, value: Offer[K]) => update({ ...offer, [key]: value });
  const publicOffer = asPublic(offer, services);
  const total = offerPrice(offer, publicOffer.services);
  const categories = [...new Set(services.map(serviceCategory))];
  return <form className="offer-admin-form" onSubmit={event => {
    event.preventDefault();
    const submit = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    save({ ...offer, starts_at: isoDateTime(start), ends_at: noExpiry ? null : isoDateTime(end),
      coupon: couponMode ? offer.coupon : null, state: submit?.value === 'draft' ? 'draft' : 'published' });
  }}>
    <header><h2>{offer.id ? 'Edit offer' : 'Create offer'}</h2>
      <button type="button" onClick={close}>Cancel</button></header>
    <div className="offer-editor-grid">
      <div className="offer-editor-fields">
        <fieldset><legend>Offer information</legend><div className="offer-field-grid">
          <label>Title<input required maxLength={120} value={offer.title} onChange={event => set('title', event.target.value)} /></label>
          <label>Promotional label<input maxLength={32} value={offer.label} onChange={event => set('label', event.target.value)} placeholder="Festival Special" /></label>
          <label>Short description<textarea maxLength={350} value={offer.description} onChange={event => set('description', event.target.value)} /></label>
          <label>Detailed description<textarea maxLength={2000} value={offer.details} onChange={event => set('details', event.target.value)} /></label>
          <label>Offer type<select value={offer.theme} onChange={event => set('theme', event.target.value)}>
            {Object.entries(themes).map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></label>
          <label>Offer photograph<input list="salon-offer-photos" maxLength={500} value={offer.image_url}
            onChange={event => set('image_url', event.target.value)} placeholder="Salon photo or HTTPS image URL" />
            <datalist id="salon-offer-photos">{Object.keys(salonPhotos).map(photo => <option key={photo} value={`/salon/${photo}.webp`} />)}</datalist></label>
        </div></fieldset>
        <fieldset><legend>Included services</legend>
          <div className="offer-admin-actions">
            <label>Service category<select value={category} onChange={event => setCategory(event.target.value)}><option value="">All categories</option>
              {categories.map(item => <option key={item}>{item}</option>)}</select></label>
            <button type="button" onClick={() => set('service_ids', [...new Set([...offer.service_ids,
              ...services.filter(service => !category || serviceCategory(service) === category).map(service => service.id)])])}>
              {category ? 'Select category' : 'Select all eligible services'}</button>
            <button type="button" onClick={() => set('service_ids', [])}>Clear</button>
          </div>
          <div className="offer-service-options">{services.filter(service => !category || serviceCategory(service) === category).map(service =>
            <Check key={service.id} checked={offer.service_ids.includes(service.id)}
              label={`${service.name} · ${money(Math.round(service.price * 100))} · ${service.duration_minutes} min · Available`}
              onChange={checked => set('service_ids', checked ? [...offer.service_ids, service.id] : offer.service_ids.filter(id => id !== service.id))} />)}</div>
          {offer.service_ids.length !== publicOffer.services.length && <p className="offer-warning">One or more selected services are unavailable. Clear and reselect services before publishing.</p>}
          <p>{publicOffer.services.length} selected · {money(total.original)} · {publicOffer.services.reduce((sum, service) => sum + service.duration_minutes, 0)} min</p>
        </fieldset>
        <fieldset><legend>Discount and redemption</legend><div className="offer-field-grid">
          <label>Discount type<select value={offer.kind} onChange={event => {
            const kind = event.target.value as Offer['kind'];
            setAmount('10');
            if (kind === 'package') setCap('');
            update({ ...offer, kind, value: 1000, cap: kind === 'package' ? null : offer.cap });
          }}>{Object.entries(kinds).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
          <label>{isPercentage(offer) ? 'Discount (%)' : offer.kind === 'package' ? 'Package price (₹)' : 'Discount (₹)'}
            <input type="number" required min=".01" max={isPercentage(offer) ? 100 : 1000000} step=".01" value={amount}
              onChange={event => { setAmount(event.target.value); set('value', Math.round(Number(event.target.value) * 100)); }} /></label>
          <label>Minimum booking value (₹)<input type="number" min="0" step=".01" value={minimum}
            onChange={event => { setMinimum(event.target.value); set('minimum', Math.round(Number(event.target.value) * 100)); }} /></label>
          {offer.kind !== 'package' && <label>Maximum discount (₹)<input type="number" min=".01" step=".01" value={cap}
            onChange={event => { setCap(event.target.value); set('cap', event.target.value ? Math.round(Number(event.target.value) * 100) : null); }} /></label>}
          <label>Total redemption limit<input type="number" min="1" value={offer.max_uses ?? ''} onChange={event => set('max_uses', event.target.valueAsNumber || null)} /></label>
          <label>Redemptions per phone<input type="number" min="1" value={offer.max_per_customer ?? ''} onChange={event => set('max_per_customer', event.target.valueAsNumber || null)} /></label>
          <label>Apply offer<select value={couponMode ? 'coupon' : 'automatic'} onChange={event => setCouponMode(event.target.value === 'coupon')}>
            <option value="automatic">Automatically</option><option value="coupon">With a coupon</option></select></label>
          {couponMode && <label>Coupon code<input required autoComplete="off" pattern="[A-Za-z0-9_\\-]{1,32}" maxLength={32}
            value={offer.coupon ?? ''} onChange={event => set('coupon', event.target.value.toUpperCase())} /></label>}
        </div>
          <Check label="First booking only, based on the phone number entered" checked={offer.first_only} onChange={value => set('first_only', value)} />
          <Check label="Combine with compatible offers on different services" checked={offer.stack} onChange={value => set('stack', value)} />
          <p className="offer-terms">Combine only when both offers allow it. Each service can receive one discount.</p>
        </fieldset>
        <fieldset><legend>Schedule · India Standard Time</legend><div className="offer-field-grid">
          <label>Start date and time<input type="datetime-local" required value={start}
            onChange={event => { setStart(event.target.value); if (event.target.value) set('starts_at', isoDateTime(event.target.value)); }} /></label>
          <label>Eligibility date<select value={offer.basis} onChange={event => set('basis', event.target.value as Offer['basis'])}>
            <option value="appointment">Appointment must fall in the offer window</option><option value="booking">Booking must be made in the offer window</option></select></label>
          <Check label="No expiry" checked={noExpiry} onChange={value => { setNoExpiry(value); set('ends_at', value || !end ? null : isoDateTime(end)); }} />
          {!noExpiry && <label>End date and time<input type="datetime-local" required value={end} min={start}
            onChange={event => { setEnd(event.target.value); set('ends_at', event.target.value ? isoDateTime(event.target.value) : null); }} /></label>}
          <label>Appointments from<input type="time" required={Boolean(offer.hour_end)} value={offer.hour_start?.slice(0, 5) ?? ''}
            onChange={event => set('hour_start', event.target.value || null)} /></label>
          <label>Appointments before<input type="time" required={Boolean(offer.hour_start)} value={offer.hour_end?.slice(0, 5) ?? ''}
            onChange={event => set('hour_end', event.target.value || null)} /></label>
        </div><p className="offer-terms">Leave weekdays unchecked to allow every day.</p>
          <div className="offer-admin-actions">{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day, index) =>
            <Check key={day} label={day} checked={offer.weekdays.includes(index)} onChange={value =>
              set('weekdays', value ? [...offer.weekdays, index] : offer.weekdays.filter(item => item !== index))} />)}</div>
        </fieldset>
        <fieldset><legend>Display settings</legend>
          <div className="offer-field-grid">{Object.entries(displays).map(([name, label]) => {
            const key = name as keyof typeof displays;
            return <Check key={key} label={label} checked={offer.display[key]} onChange={value => set('display', { ...offer.display, [key]: value })} />;
          })}
          <label>Display priority<input type="number" value={offer.priority} onChange={event => set('priority', event.target.valueAsNumber || 0)} /></label></div>
        </fieldset>
        <div className="offer-admin-actions">
          <button type="submit" value="draft" disabled={busy}>Save Draft</button>
          <button type="button" onClick={preview}>Preview Offer</button>
          <button className="offer-cta" type="submit" value="published" disabled={busy}>{offer.state === 'published' ? 'Update Published Offer' : 'Publish Offer'}</button>
        </div>
      </div>
      <aside className="offer-editor-preview"><h3>Live preview</h3><OfferCard offer={publicOffer} preview displaySettings={settings} previewNow={now} />
        {isCombo(offer) && <p>Package total {money(total.final)} · Save {money(total.discount)}</p>}
      </aside>
    </div>
  </form>;
}

export default function AdminOffers() {
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [settings, setSettings] = useState<OfferSettings>(settingsDefaults);
  const [editor, setEditor] = useState<Offer | null>(null);
  const [editorRevision, setEditorRevision] = useState(0);
  const [preview, setPreview] = useState<Offer | null>(null);
  const [reportOffer, setReportOffer] = useState('');
  const [from, setFrom] = useState('');
  const [through, setThrough] = useState('');
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [scheduleTick, setScheduleTick] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ from, through, id: reportOffer });
    fetch(`${endpoint}?${params}`, { signal: controller.signal }).then(async response => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      if (!controller.signal.aborted) {
        setDashboard(data); setScheduleTick(data.now);
      }
    }).catch(err => { if (!controller.signal.aborted) setError(err.message || 'Unable to load offers.'); });
    return () => controller.abort();
  }, [from, through, reportOffer, revision]);
  const savedSettings = dashboard?.settings;
  useEffect(() => { if (savedSettings && !showSettings) setSettings(savedSettings); }, [savedSettings, showSettings]);
  useEffect(() => {
    if (!dashboard) return;
    const next = Math.min(...dashboard.offers.filter(offer => offer.state === 'published')
      .flatMap(offer => [Date.parse(offer.starts_at), Date.parse(offer.ends_at ?? '')]).filter(time => time > scheduleTick));
    if (!Number.isFinite(next)) return;
    const timeout = setTimeout(() => setRevision(value => value + 1), Math.min(2147483647, Math.max(100, next - scheduleTick + 50)));
    return () => clearTimeout(timeout);
  }, [dashboard, scheduleTick]);
  useEffect(() => { if (preview) dialog.current?.showModal(); }, [preview]);

  async function save(body: object, closeEditor = false) {
    setBusy(true); setError(''); setNotice('');
    try {
      const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      if (closeEditor) setEditor(null);
      if ('settings' in body) setShowSettings(false);
      setNotice('Changes saved.');
      setRevision(value => value + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save.');
      top.current?.scrollIntoView({ block: 'start' });
    } finally { setBusy(false); }
  }

  function open(offer: Offer) {
    setEditorRevision(value => value + 1); setEditor(offer);
    top.current?.scrollIntoView({ block: 'start' });
  }

  const report = dashboard?.report;
  function statusCount(status: string) { return dashboard?.offers.filter(offer => offerStatus(offer, scheduleTick) === status).length ?? 0; }
  const stats = dashboard ? [
    ['Total offers', dashboard.offers.length], ['Active', statusCount('active')], ['Scheduled', statusCount('scheduled')],
    ['Expired', statusCount('expired')], ['Disabled', statusCount('disabled')],
    ...(report ? [['Offer bookings', report.bookings], ['Completed offer bookings', report.completed],
      ['Discounts given', money(report.discount)], ['Collected revenue', money(report.revenue)]] : []),
  ] : [];

  return <div className="offer-admin" ref={top}>
    <header><div><Gift size={24} aria-hidden="true" /><h1>Offers &amp; Promotions</h1></div>
      {dashboard && !editor && <button type="button" className="offer-cta" onClick={() => open(blank())}><Plus size={17} />Create Offer</button>}</header>
    {error && <p className="offer-warning" role="alert">{error}</p>}
    {notice && <p className="offer-green" role="status">{notice}</p>}
    {!dashboard && !error && <p role="status">Loading offers…</p>}
    {dashboard && editor && <OfferEditor key={editorRevision} offer={editor} services={dashboard.services} update={setEditor}
      close={() => setEditor(null)} save={offer => void save({ offer }, true)} preview={() => setPreview(editor)} busy={busy}
      settings={dashboard.settings} now={scheduleTick} />}
    {dashboard && !editor && <>
      <section className="offer-admin-panel" aria-labelledby="offer-report-title">
        <h2 id="offer-report-title">Overview</h2>
        {dashboard.reportNotice && <p className="offer-warning" role="status">{dashboard.reportNotice}</p>}
        <div className="offer-admin-actions"><label>Redemptions from<input type="date" value={from} max={through || undefined} onChange={event => setFrom(event.target.value)} /></label>
          <label>Through<input type="date" min={from || undefined} value={through} onChange={event => setThrough(event.target.value)} /></label></div>
        <div className="offer-metrics">{stats.map(([label, value]) => <div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
        {report?.top && <p>Most used offer · {report.top}</p>}{report?.combo && <p>Most popular combo · {report.combo}</p>}
      </section>
      <section className="offer-admin-panel">
        <h2>Manage offers</h2>
        {!dashboard.offers.length && <p>Create your first offer to start promoting your services.</p>}
        <div className="offer-table" aria-label="Offer management">
          {dashboard.offers.map(offer => {
            const data = asPublic(offer, dashboard.services);
            const examples = isCombo(offer) ? [data.services] : data.services.map(service => [service]);
            const prices = examples.filter(items => items.length).map(items => offerPrice(offer, items));
            const photo = data.services[0];
            const fallback = servicePhoto(photo?.name ?? '', photo?.catalogue_photo);
            return <article key={offer.id} className="offer-admin-row">
              <img src={offer.image_url || `/salon/${fallback === 'unisex-haircut' ? 'haircut' : fallback}.webp`} alt="" width={85} height={70} loading="lazy" referrerPolicy="no-referrer" />
              <div><h3>{offer.title}</h3><p>{themes[offer.theme as keyof typeof themes]} · {kinds[offer.kind]}</p>
                <p>{data.services.map(service => service.name).join(', ') || 'Services unavailable'}</p>
                {prices.map((price, index) => <p key={index}><s>{money(price.original)}</s> <strong>{money(price.final)}</strong> <span className="offer-green">Save {money(price.discount)}</span></p>)}</div>
              <div><strong className="offer-admin-status">{offerStatus(offer, scheduleTick)}</strong>
                <p>Starts {ist.format(new Date(offer.starts_at))}</p><p>{offer.ends_at ? `Ends ${ist.format(new Date(offer.ends_at))}` : 'No expiry'}</p>
                {report && <p>{report.counts[offer.id] ?? 0} redemptions</p>}</div>
              <div className="offer-admin-actions">
                {offer.state !== 'archived' && <button type="button" onClick={() => open(offer)}>Edit</button>}
                <button type="button" onClick={() => setPreview(offer)}>Preview</button>
                <button type="button" onClick={() => open({ ...offer, id: '', state: 'draft', title: `${offer.title} (copy)`.slice(0, 120) })}>Duplicate</button>
                {report && <button type="button" onClick={() => setReportOffer(offer.id)}>View Bookings</button>}
                {offer.state !== 'archived' && (offer.state === 'published'
                  ? <button type="button" disabled={busy} onClick={() => { if (confirm(`Deactivate ${offer.title}?`)) void save({ action: 'disabled', id: offer.id }); }}>Deactivate</button>
                  : <button type="button" disabled={busy} onClick={() => { if (confirm(`Publish ${offer.title} with its current schedule?`)) void save({ offer: { ...offer, state: 'published' } }); }}>Activate</button>)}
                {offer.state !== 'archived' && <button type="button" disabled={busy} onClick={() => { if (confirm(`Archive ${offer.title} and retain its booking history?`)) void save({ action: 'archived', id: offer.id }); }}>Archive</button>}
              </div>
            </article>;
          })}
        </div>
        {reportOffer && report && <section className="offer-admin-panel"><header><h3>Bookings · {dashboard.offers.find(offer => offer.id === reportOffer)?.title}</h3>
          <button type="button" onClick={() => setReportOffer('')}>Close bookings</button></header>
          {report?.records.length ? <ul>{report.records.map(record => <li key={record.booking_reference}>
            {record.booking_reference} · {ist.format(new Date(record.redeemed_at))} · {record.status ?? 'Record removed'} · {money(record.discount_amount)} saved
          </li>)}</ul> : <p>No matching redemptions.</p>}</section>}
      </section>
      <section className="offer-admin-panel"><header><h2>Offer Display Settings</h2>
        <button type="button" onClick={() => setShowSettings(value => !value)}>{showSettings ? 'Cancel' : 'Edit Settings'}</button></header>
        {showSettings && <form onSubmit={event => { event.preventDefault(); void save({ settings }); }}>
          <div className="offer-field-grid">{Object.entries(globalToggles).map(([name, label]) => {
            const key = name as keyof typeof globalToggles;
            return <Check key={key} label={label} checked={settings[key]} onChange={value => setSettings({ ...settings, [key]: value })} />;
          })}
            <label>Maximum homepage cards<input type="number" min="1" max="12" required value={settings.limit}
              onChange={event => setSettings({ ...settings, limit: event.target.valueAsNumber || 0 })} /></label>
            <label>Floating button position<select value={settings.position} onChange={event => setSettings({ ...settings, position: event.target.value })}>
              <option value="right">Right</option><option value="left">Left</option></select></label>
            <label>Default display order<select value={settings.order} onChange={event => setSettings({ ...settings, order: event.target.value })}>
              <option value="priority">Featured / priority</option><option value="savings">Highest discount</option><option value="ending">Ending soon</option></select></label>
            <label>Glow intensity<select value={settings.intensity} onChange={event => setSettings({ ...settings, intensity: event.target.value })}>
              <option value="subtle">Subtle</option><option value="medium">Medium</option><option value="strong">Strong</option></select></label>
            <label>Animation style<select value={settings.animation} onChange={event => setSettings({ ...settings, animation: event.target.value })}>
              <option value="glow">Green Glow</option><option value="shine">Green Glow + Shine</option>
              <option value="pulse">Subtle Pulse</option><option value="static">Static Badge</option></select></label>
          </div>
          <button type="submit" className="offer-cta" disabled={busy}>Save Display Settings</button>
        </form>}
      </section>
    </>}
    <dialog ref={dialog} className="offer-dialog offer-admin-preview-dialog" aria-labelledby="admin-offer-preview" onClose={() => setPreview(null)}>
      <header><h2 id="admin-offer-preview">Offer preview</h2>
        <button type="button" aria-label="Close preview" onClick={() => dialog.current?.close()}><X size={22} /></button></header>
      {preview && dashboard && <OfferCard offer={asPublic(preview, dashboard.services)} preview displaySettings={dashboard.settings} previewNow={scheduleTick} />}
    </dialog>
  </div>;
}
