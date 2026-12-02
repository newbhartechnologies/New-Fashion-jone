'use client';

import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowUpRight, Gift, X } from 'lucide-react';
import SalonPhoto, { servicePhoto } from './SalonPhoto';
import { isCombo, isPercentage, money, offerBookingLink, offerExamples, offerGroups, offerPrice,
  offerStatus, settingsDefaults, type OfferFeed, type OfferSettings, type PublicOffer } from '@/lib/offers';
import type { Service } from '@/types';

const OfferContext = createContext({ offers: [] as PublicOffer[], settings: settingsDefaults, now: 0, revision: 0, ready: false, failed: false, coupons: false });
export const useOffers = () => useContext(OfferContext);

export function OfferProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const enabled = !pathname.startsWith('/admin') && !pathname.startsWith('/booking/');
  const [feed, setFeed] = useState<(OfferFeed & { mark: number }) | null>(null);
  const [boundary, setBoundary] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let pending: AbortController | undefined;
    function refresh() {
      pending?.abort();
      pending = new AbortController();
      fetch('/api/offers', { signal: pending.signal, cache: 'no-store' })
        .then(response => response.ok ? response.json() : Promise.reject())
        .then((data: OfferFeed) => { setFeed({ ...data, mark: performance.now() }); setFailed(false); })
        .catch(error => { if (error?.name !== 'AbortError') setFailed(true); });
    }
    refresh();
    function onVisible() { if (document.visibilityState === 'visible') refresh(); }
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      pending?.abort();
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [enabled, pathname, boundary]);

  const now = feed ? feed.now + (performance.now() - feed.mark) : 0;
  useEffect(() => {
    if (!feed || !enabled) return;
    const next = Math.min(...[...feed.offers, ...feed.couponWindows].flatMap(offer => [Date.parse(offer.starts_at), Date.parse(offer.ends_at ?? '')])
      .filter(time => time > feed.now));
    if (!Number.isFinite(next)) return;
    const remaining = next - feed.now - (performance.now() - feed.mark);
    const timer = setTimeout(() => setBoundary(value => value + 1), Math.min(2147483647, Math.max(100, remaining + 40)));
    return () => clearTimeout(timer);
  }, [feed, enabled]);
  const settings = feed?.settings ?? settingsDefaults;
  const offers = enabled && settings.enabled && feed ? feed.offers.filter(offer => offerStatus(offer, now) === 'active') : [];
  const coupons = feed?.couponWindows.some(offer => offerStatus({ ...offer, state: 'published' }, now) === 'active') ?? false;
  return <OfferContext.Provider value={{ offers, settings, now, revision: feed?.now ?? 0, ready: feed !== null, failed, coupons }}>{children}</OfferContext.Provider>;
}

function badgeText(offer: PublicOffer, price: ReturnType<typeof offerPrice>) {
  if (isPercentage(offer) && price.discount === Math.round(price.original * offer.value / 10000)) return `${offer.value / 100}% OFF`;
  if (isCombo(offer) && !isPercentage(offer)) return 'COMBO DEAL';
  return `SAVE ${money(price.discount)}`;
}

function useOfferVisibility<T extends HTMLElement>() {
  const element = useRef<T>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!element.current || !('IntersectionObserver' in window)) {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(element.current);
    return () => observer.disconnect();
  }, []);
  return { element, visible };
}

export function OfferBadge({ children, offer, animate = true, displaySettings }: {
  children: React.ReactNode; offer?: PublicOffer; animate?: boolean; displaySettings?: OfferSettings;
}) {
  const context = useOffers();
  const { element, visible } = useOfferVisibility<HTMLSpanElement>();
  const settings = displaySettings ?? context.settings;
  const motion = animate && settings.glow && offer?.display.glow !== false
    ? settings.animation === 'shine' && offer?.display.shine === false ? 'glow' : settings.animation : 'static';
  return <span ref={element} className="offer-badge" data-motion={motion} data-visible={visible} data-intensity={settings.intensity}>{children}</span>;
}

function Countdown({ endsAt, previewNow }: { endsAt: string; previewNow?: number }) {
  const context = useOffers();
  const now = previewNow ?? context.now;
  const [seconds, setSeconds] = useState<number | null>(null);
  useEffect(() => {
    if (!now) return;
    const mark = performance.now();
    function tick() { setSeconds(Math.max(0, Math.ceil((Date.parse(endsAt) - now - performance.now() + mark) / 1000))); }
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [now, endsAt]);
  if (!seconds) return null;
  return <div className="offer-countdown" role="timer" aria-label="Offer time remaining">
    {[['Days', Math.floor(seconds / 86400)], ['Hours', Math.floor(seconds / 3600) % 24],
      ['Min', Math.floor(seconds / 60) % 60], ['Sec', seconds % 60]].map(([unit, value]) =>
        <span key={unit}><strong>{String(value).padStart(2, '0')}</strong>{unit}</span>)}
  </div>;
}

const validity = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });

export function OfferCard({ offer, preview = false, displaySettings, previewNow }: {
  offer: PublicOffer; preview?: boolean; displaySettings?: OfferSettings; previewNow?: number;
}) {
  const context = useOffers();
  const settings = displaySettings ?? context.settings;
  const examples = offerExamples(offer);
  const price = examples[0] ?? { services: offer.services, ...offerPrice(offer, offer.services) };
  const photo = offer.services[0];
  return <article className="offer-card">
    <div className="offer-card-media">
      {offer.image_url ? <img src={offer.image_url} alt="" width={640} height={400} loading="lazy" decoding="async" referrerPolicy="no-referrer" />
        : <SalonPhoto decorative photo={servicePhoto(photo?.name ?? '', photo?.catalogue_photo)} />}
      <OfferBadge offer={offer} displaySettings={settings}>{badgeText(offer, price)}</OfferBadge>
    </div>
    <div className="offer-card-body">
      {offer.label && <p className="offer-eyebrow">{offer.label}</p>}
      <h3>{offer.title || 'Offer preview'}</h3>
      {offer.description && <p>{offer.description}</p>}
      {offer.details && <details><summary>Offer details</summary><p>{offer.details}</p></details>}
      {offer.conditional && <p className="offer-terms">Eligibility is checked during booking.</p>}
      {offer.minimum > 0 && <p className="offer-terms">Minimum booking {money(offer.minimum)}</p>}
      {offer.ends_at && <p className="offer-terms">Ends {validity.format(new Date(offer.ends_at))} IST</p>}
      {offer.ends_at && settings.countdown && offer.display.countdown && <Countdown endsAt={offer.ends_at} previewNow={previewNow} />}
      {examples.map(example => <div className="offer-option" key={example.services.map(service => service.id).join(',')}>
        <span>{example.services.map(service => service.name).join(' + ')}</span>
        <div className="offer-price">
          {offer.display.original && <s>{money(example.original)}</s>}
          <strong>{money(example.final)}</strong>
          {offer.display.savings && <span className="offer-green">Save {money(example.discount)}</span>}
        </div>
        {!preview && <Link className="offer-cta" href={offerBookingLink(offer, example.services)}>Book Offer <ArrowUpRight size={16} /></Link>}
      </div>)}
    </div>
  </article>;
}

export function rankedOffers(offers: PublicOffer[], order: string) {
  const saving = (offer: PublicOffer) => Math.max(...offerExamples(offer).map(price => price.discount));
  const price = (offer: PublicOffer) => Math.min(...offerExamples(offer).map(example => example.final));
  const end = (offer: PublicOffer) => offer.ends_at ? Date.parse(offer.ends_at) : Number.MAX_SAFE_INTEGER;
  return [...offers].sort((a, b) => (order === 'savings' ? saving(b) - saving(a)
    : order === 'price' ? price(a) - price(b)
      : order === 'ending' ? end(a) - end(b)
        : Number(b.display.featured) - Number(a.display.featured)) || b.priority - a.priority || a.id.localeCompare(b.id));
}

function headline(offers: PublicOffer[]) {
  const prices = offers.flatMap(offer => offerExamples(offer).map(price => ({ ...price, percentage: isPercentage(offer) })));
  const percent = Math.max(0, ...prices.filter(price => price.percentage).map(price => price.percent));
  return percent > 0 ? `Up to ${percent}% off` : `Save up to ${money(Math.max(0, ...prices.map(price => price.discount)))}`;
}

export function OfferHero() {
  const { offers, settings } = useOffers();
  const visible = offers.filter(offer => offer.display.hero && offer.display.homepage);
  if (!settings.hero || !settings.homepage || !visible.length) return null;
  return <a className="offer-hero" data-animate={settings.glow && settings.animation !== 'static'} href="#special-offers">
    <Gift size={24} aria-hidden="true" /><span>Exclusive Salon Offers</span><OfferBadge>{headline(visible)}</OfferBadge>
    <strong>Explore Offers <ArrowUpRight size={15} /></strong>
  </a>;
}

export function HomeOffers() {
  const { offers, settings } = useOffers();
  const visible = rankedOffers(offers.filter(offer => offer.display.homepage), settings.order).slice(0, settings.limit);
  if (!settings.homepage || !visible.length) return null;
  return <section className="home-wrap premium-section" id="special-offers">
    <div className="premium-page-heading"><p className="home-kicker">Exclusive Benefits</p>
      <h2>Style More. Spend Less.</h2>
      <p>Discover exclusive offers and premium salon packages designed for your perfect look.</p></div>
    <div className="offer-grid">{visible.map(offer => <OfferCard key={offer.id} offer={offer} />)}</div>
  </section>;
}

export function OffersCatalogue() {
  const { offers, settings, ready, failed } = useOffers();
  const [filter, setFilter] = useState('All Offers');
  const [sort, setSort] = useState('');
  const active = offers.filter(offer => offer.display.page);
  const categories = ['All Offers', ...new Set(active.flatMap(offerGroups))];
  const selected = categories.includes(filter) ? filter : categories[0];
  const visible = rankedOffers(active.filter(offer => selected === categories[0] || offerGroups(offer).includes(selected)), sort || settings.order);
  return !ready ? <p role="status">{failed ? 'Offers are temporarily unavailable.' : 'Checking current offers…'}</p> : !active.length
    ? <div className="offer-empty"><Gift size={32} aria-hidden="true" /><h2>New Offers Coming Soon</h2>
      <p>Discover our regular salon services while we prepare something special for you.</p>
      <Link href="/services" className="offer-cta">Explore Services <ArrowUpRight size={16} /></Link></div>
    : <><div className="offer-toolbar">
      <div className="premium-filters" aria-label="Filter offers">{categories.map(category =>
        <button key={category} type="button" onClick={() => setFilter(category)} aria-pressed={selected === category}>{category}</button>)}</div>
      <label>Sort offers <select value={sort || settings.order} onChange={event => setSort(event.target.value)}>
        <option value="priority">Featured</option><option value="savings">Highest Discount</option>
        <option value="price">Lowest Price</option><option value="ending">Ending Soon</option>
      </select></label>
    </div><div className="offer-grid">{visible.map(offer => <OfferCard key={offer.id} offer={offer} />)}</div></>;
}

const offerPositionKey = 'salon:floating-offers-position';
const dragThreshold = 7;
const snapDistance = 24;
const clamp = (value: number, max: number) => Math.min(Math.max(0, value), max);
type Point = { x: number; y: number };

function FloatingOfferTrigger({ booking, side, animate, label, open }: {
  booking: boolean; side: OfferSettings['position']; animate: boolean; label: string; open: () => void;
}) {
  const area = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const instructions = useId();
  const preferred = useRef<Point | null>(null);
  const point = useRef<Point>({ x: 0, y: 0 });
  const bounds = useRef({ x: 0, y: 0, width: 0, height: 0 });
  const gesture = useRef<{ id: number; start: Point; last: Point; origin: Point; moved: boolean } | null>(null);
  const suppressClick = useRef(false);

  function place(next: Point) {
    const { x, y, width, height } = bounds.current;
    point.current = { x: clamp(next.x, width), y: clamp(next.y, height) };
    card.current?.style.setProperty('transform', `translate3d(${x + point.current.x}px, ${y + point.current.y}px, 0)`);
  }

  useLayoutEffect(() => {
    const region = area.current!;
    const panel = card.current!;
    const viewport = window.visualViewport;
    const bookingControl = document.querySelector(booking ? '.wizard-bar' : '.public-mobile-book');
    const header = booking ? null : document.querySelector('.public-header');
    preferred.current = null;
    try {
      const saved = JSON.parse(localStorage.getItem(offerPositionKey) ?? 'null');
      if (Number.isFinite(saved?.x) && Number.isFinite(saved?.y)) {
        preferred.current = { x: clamp(saved.x, 1), y: clamp(saved.y, 1) };
      }
    } catch { /* Storage may be disabled or contain invalid data. */ }

    function measure() {
      const { left, right, top, bottom } = region.getBoundingClientRect();
      const visualLeft = viewport?.offsetLeft ?? 0;
      const visualTop = viewport?.offsetTop ?? 0;
      const visualRight = visualLeft + (viewport?.width ?? document.documentElement.clientWidth);
      const visualBottom = visualTop + (viewport?.height ?? document.documentElement.clientHeight);
      const x = Math.max(left, visualLeft);
      const headerBottom = header?.getBoundingClientRect().bottom ?? 0;
      const y = Math.max(top, visualTop, headerBottom + 8);
      const control = bookingControl?.getBoundingClientRect();
      const availableBottom = control?.height && control.top < visualBottom && control.bottom > y
        ? Math.min(bottom, visualBottom, control.top - 8) : Math.min(bottom, visualBottom);
      panel.style.maxWidth = `${Math.max(0, Math.min(right, visualRight) - x)}px`;
      const size = panel.getBoundingClientRect();
      const width = Math.max(0, Math.min(right, visualRight) - x - size.width);
      const height = Math.max(0, availableBottom - y - size.height);
      bounds.current = { x: x - left, y: y - top, width, height };
      delete panel.dataset.settling;
      if (gesture.current) {
        place(point.current);
        if (gesture.current.moved) {
          gesture.current.start = gesture.current.last;
          gesture.current.origin = point.current;
        }
      } else {
        place({ x: (preferred.current?.x ?? Number(side !== 'left')) * width, y: (preferred.current?.y ?? 1) * height });
      }
      panel.dataset.ready = 'true';
    }

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(region);
    observer.observe(panel);
    if (bookingControl) observer.observe(bookingControl);
    if (header) observer.observe(header);
    window.addEventListener('resize', measure);
    viewport?.addEventListener('resize', measure);
    viewport?.addEventListener('scroll', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
      viewport?.removeEventListener('resize', measure);
      viewport?.removeEventListener('scroll', measure);
    };
  }, [booking, side]);

  function savePosition() {
    const { width, height } = bounds.current;
    preferred.current = {
      x: width ? point.current.x / width : preferred.current?.x ?? Number(side !== 'left'),
      y: height ? point.current.y / height : preferred.current?.y ?? 1,
    };
    try { localStorage.setItem(offerPositionKey, JSON.stringify(preferred.current)); } catch { /* In-memory movement still works. */ }
  }

  function move(event: PointerEvent<HTMLButtonElement>) {
    const active = gesture.current;
    if (!active || active.id !== event.pointerId) return;
    active.last = { x: event.clientX, y: event.clientY };
    const x = event.clientX - active.start.x;
    const y = event.clientY - active.start.y;
    if (!active.moved && Math.hypot(x, y) < dragThreshold) return;
    active.moved = true;
    card.current!.dataset.dragging = 'true';
    place({ x: active.origin.x + x, y: active.origin.y + y });
  }

  function finish(event: PointerEvent<HTMLButtonElement>, released: boolean) {
    const active = gesture.current;
    if (!active || active.id !== event.pointerId) return;
    if (released) move(event);
    gesture.current = null;
    delete card.current!.dataset.dragging;
    suppressClick.current = active.moved || !released;
    if (!active.moved) return;
    if (released) {
      const { x, y } = point.current;
      const { width } = bounds.current;
      if (Math.min(x, width - x) <= snapDistance) {
        card.current!.dataset.settling = 'true';
        place({ x: x <= width - x ? 0 : width, y });
      }
    }
    savePosition();
  }

  return <div className="offer-float-area" ref={area}>
    <div className="offer-float-position" ref={card} data-position={side}>
      <button className="offer-float" data-animate={animate} type="button" aria-haspopup="dialog"
        aria-describedby={instructions}
        onPointerDown={event => {
          if (!event.isPrimary || event.button !== 0 || gesture.current) return;
          suppressClick.current = false;
          if (card.current!.dataset.settling) {
            const offset = card.current!.getBoundingClientRect();
            const region = area.current!.getBoundingClientRect();
            delete card.current!.dataset.settling;
            place({ x: offset.left - region.left - bounds.current.x, y: offset.top - region.top - bounds.current.y });
          }
          const start = { x: event.clientX, y: event.clientY };
          gesture.current = { id: event.pointerId, start, last: start, origin: point.current, moved: false };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={move}
        onPointerUp={event => finish(event, true)}
        onPointerCancel={event => finish(event, false)}
        onLostPointerCapture={event => finish(event, false)}
        onDragStart={event => event.preventDefault()}
        onClick={event => {
          if (event.detail === 0 || !suppressClick.current) open();
        }}
        onKeyDown={event => {
          const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
          if (!direction || gesture.current || event.altKey || event.ctrlKey || event.metaKey) return;
          event.preventDefault();
          delete card.current!.dataset.settling;
          const step = event.shiftKey ? 48 : 12;
          place({ x: point.current.x + direction[0] * step, y: point.current.y + direction[1] * step });
          savePosition();
        }}>
        <Gift size={23} aria-hidden="true" /><strong>Offers</strong><OfferBadge>{label}</OfferBadge>
      </button>
      <span id={instructions} className="sr-only">Use arrow keys to move Offers. Hold Shift for larger steps.</span>
      <button className="offer-float-reset" type="button" onClick={() => {
        preferred.current = null;
        try { localStorage.removeItem(offerPositionKey); } catch { /* Reset still works for this visit. */ }
        card.current!.dataset.settling = 'true';
        place({ x: side === 'left' ? 0 : bounds.current.width, y: bounds.current.height });
      }}>Reset Position</button>
    </div>
  </div>;
}

export function FloatingOffers({ booking = false }: { booking?: boolean }) {
  const { settings, offers } = useOffers();
  const dialog = useRef<HTMLDialogElement>(null);
  const pathname = usePathname();
  useEffect(() => { dialog.current?.close(); }, [pathname]);
  const visible = rankedOffers(offers.filter(offer => offer.display.floating), settings.order);
  if (!settings.floating || !visible.length) return null;
  return <>
    <FloatingOfferTrigger booking={booking} side={settings.position} animate={settings.glow && settings.animation !== 'static'}
      label={headline(visible)} open={() => dialog.current?.showModal()} />
    <dialog className="offer-dialog" ref={dialog} aria-labelledby="offer-dialog-title">
      <header><h2 id="offer-dialog-title">Exclusive Salon Offers</h2>
        <button type="button" aria-label="Close offers" onClick={() => dialog.current?.close()}><X size={23} /></button></header>
      <div className="offer-grid">{visible.map(offer => <OfferCard key={offer.id} offer={offer} />)}</div>
      <Link href="/offers" className="offer-cta" onClick={() => dialog.current?.close()}>View All Offers <ArrowUpRight size={16} /></Link>
    </dialog>
  </>;
}

export function serviceOffer(offers: PublicOffer[], service: Service, placement: 'services' | 'booking') {
  return offers.filter(offer => offer.display[placement] && !isCombo(offer) && offer.service_ids.includes(service.id))
    .flatMap(offer => offerExamples(offer).filter(price => price.services[0].id === service.id).map(price => ({ offer, price })))
    .sort((a, b) => Number(a.offer.conditional) - Number(b.offer.conditional) || b.price.discount - a.price.discount || b.offer.priority - a.offer.priority)[0];
}

export function ServiceOfferPrice({ service, placement }: { service: Service; placement: 'services' | 'booking' }) {
  const { offers } = useOffers();
  const found = serviceOffer(offers, service, placement);
  if (!found) return <strong className="salon-price">{money(Math.round(service.price * 100))}</strong>;
  const { offer, price } = found;
  return <span className="offer-service-price">
    <OfferBadge offer={offer}>{badgeText(offer, price)}</OfferBadge>
    <span>{offer.display.original && <s>{money(price.original)}</s>} <strong className="salon-price">{money(price.final)}</strong></span>
    {offer.display.savings && <small className="offer-green">Save {money(price.discount)}</small>}
    <small>{offer.title}{offer.conditional ? ' · Eligibility applies' : ''}</small>
  </span>;
}
