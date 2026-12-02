'use client';

import { createContext, useContext, useEffect, useRef, useState } from 'react';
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

export function FloatingOffers({ booking = false }: { booking?: boolean }) {
  const { settings, offers } = useOffers();
  const dialog = useRef<HTMLDialogElement>(null);
  const pathname = usePathname();
  useEffect(() => { dialog.current?.close(); }, [pathname]);
  const visible = rankedOffers(offers.filter(offer => offer.display.floating), settings.order);
  if (!settings.floating || !visible.length) return null;
  return <>
    <button className={`offer-float${booking ? ' offer-float-booking' : ''}`} data-position={settings.position} data-animate={settings.glow && settings.animation !== 'static'}
      type="button" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
      <Gift size={23} aria-hidden="true" /><strong>Offers</strong><OfferBadge>{headline(visible)}</OfferBadge>
    </button>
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
