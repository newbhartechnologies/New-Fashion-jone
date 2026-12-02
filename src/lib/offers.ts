import type { Service } from '@/types';
import { serviceCategory } from './service-catalogue';

export const displayDefaults = {
  featured: false, homepage: true, page: true, services: true, booking: true,
  floating: true, hero: true, countdown: false, glow: true, shine: true, notify: true,
  original: true, savings: true,
};
export const settingsDefaults = {
  enabled: true, homepage: true, nav: true, floating: true, hero: true, glow: true,
  countdown: true, notify: true, limit: 4, position: 'right', intensity: 'medium',
  animation: 'shine', order: 'priority',
};
export type OfferSettings = typeof settingsDefaults;
export type Offer = {
  id: string; title: string; description: string; details: string; image_url: string; label: string;
  theme: string; kind: 'percentage' | 'fixed' | 'package' | 'combo_percentage'; value: number;
  starts_at: string; ends_at: string | null; coupon: string | null; basis: 'booking' | 'appointment';
  weekdays: number[]; hour_start: string | null; hour_end: string | null;
  state: 'draft' | 'published' | 'disabled' | 'archived'; priority: number;
  max_uses: number | null; max_per_customer: number | null; first_only: boolean;
  minimum: number; cap: number | null; stack: boolean; display: typeof displayDefaults;
  service_ids: string[];
};
export type PublicOffer = Omit<Offer, 'coupon' | 'max_uses' | 'max_per_customer'> & {
  services: Service[]; conditional: boolean;
};
export type OfferFeed = { offers: PublicOffer[]; settings: OfferSettings; now: number;
  couponWindows: { starts_at: string; ends_at: string | null }[] };
export type Quote = {
  original: number; discount: number; final: number; coupon_eligible: boolean;
  applied: { id: string; title: string; kind: Offer['kind']; value: number; original: number; discount: number;
    service_ids: string[]; coupon_applied: boolean; notify: boolean }[];
};

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: 0 });
export const money = (paise: number) => currency.format(paise / 100);
export const isCombo = (offer: Pick<Offer, 'kind'>) => offer.kind === 'package' || offer.kind === 'combo_percentage';
export const isPercentage = (offer: Pick<Offer, 'kind'>) => offer.kind === 'percentage' || offer.kind === 'combo_percentage';

export function offerPrice(offer: Pick<Offer, 'kind' | 'value' | 'cap'>, services: Service[]) {
  const original = services.reduce((total, service) => total + Math.round(service.price * 100), 0);
  const discount = Math.max(0, Math.min(original, offer.cap ?? original, offer.kind === 'package'
    ? original - offer.value : isPercentage(offer) ? Math.round(original * offer.value / 10000) : offer.value));
  return { original, discount, final: original - discount, percent: original ? Math.floor(discount * 100 / original) : 0 };
}

export function offerExamples(offer: PublicOffer) {
  const examples = isCombo(offer) ? [offer.services] : offer.services.map(service => [service]);
  return examples.map(services => ({ services, ...offerPrice(offer, services) }))
    .filter(price => price.discount > 0);
}

export function offerStatus(offer: Pick<Offer, 'state' | 'starts_at' | 'ends_at'>, now: number) {
  if (offer.state !== 'published') return offer.state;
  if (Date.parse(offer.starts_at) > now) return 'scheduled';
  if (offer.ends_at && Date.parse(offer.ends_at) <= now) return 'expired';
  return 'active';
}

export function offerGroups(offer: PublicOffer) {
  const groups = [...new Set(offer.services.map(serviceCategory))];
  if (isCombo(offer)) groups.push('Combo Packages');
  if (offer.ends_at) groups.push('Limited Time');
  if (offer.theme === 'festival') groups.push('Festival Offers');
  return groups;
}

export function offerBookingLink(offer: PublicOffer, services: Service[]) {
  return '/book?' + new URLSearchParams({ offer: offer.id, services: services.map(service => service.id).join(',') });
}
