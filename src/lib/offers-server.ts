import { getDatabase } from './supabase';
import { displayDefaults, isCombo, offerExamples, offerStatus, settingsDefaults, type Offer, type OfferFeed } from './offers';
import { getServices } from './storage';

export async function readOfferSettings(db: NonNullable<ReturnType<typeof getDatabase>>) {
  const { data } = await db.from('salon_offer_settings').select('options').eq('id', true).single().throwOnError();
  return { ...settingsDefaults, ...data.options } as typeof settingsDefaults;
}

export async function readOffers(db: NonNullable<ReturnType<typeof getDatabase>>, publicAt?: number) {
  const query = db.from('salon_offers').select('*, salon_offer_services(service_id)').order('priority', { ascending: false }).order('id');
  const { data } = await (publicAt === undefined ? query : query.eq('state', 'published').is('coupon', null)
    .or(`ends_at.is.null,ends_at.gt.${new Date(publicAt).toISOString()}`)).throwOnError();
  return (data ?? []).map(({ salon_offer_services, ...offer }) => ({
    ...offer, display: { ...displayDefaults, ...offer.display },
    service_ids: salon_offer_services.map((row: { service_id: string }) => row.service_id),
  }) as Offer);
}

export async function readOfferFeed(): Promise<OfferFeed> {
  const now = Date.now();
  const db = getDatabase();
  if (!db) return { offers: [], settings: settingsDefaults, now, couponWindows: [] };
  const settings = await readOfferSettings(db);
  if (!settings.enabled) return { offers: [], settings, now, couponWindows: [] };
  const [offers, services, couponOffers] = await Promise.all([
    readOffers(db, now), getServices(),
    db.from('salon_offers').select('starts_at, ends_at').eq('state', 'published').not('coupon', 'is', null)
      .or(`ends_at.is.null,ends_at.gt.${new Date(now).toISOString()}`).throwOnError(),
  ]);
  const byId = new Map(services.map(service => [service.id, service]));
  const candidates = await Promise.all(offers.filter(offer => ['active', 'scheduled'].includes(offerStatus(offer, now))).map(async offer => {
    const { coupon, max_uses, max_per_customer, ...publicFields } = offer;
    const applicable = offer.service_ids.flatMap(id => {
      const service = byId.get(id);
      return service ? [service] : [];
    });
    if (!applicable.length || (isCombo(offer) && applicable.length !== offer.service_ids.length)) return null;
    if (max_uses !== null) {
      const { count } = await db.from('salon_offer_redemptions').select('offer_id', { count: 'exact', head: true })
        .eq('offer_id', offer.id).throwOnError();
      if ((count ?? 0) >= max_uses) return null;
    }
    const result = { ...publicFields, services: applicable,
      conditional: Boolean(offer.first_only || offer.theme === 'first' || max_per_customer || offer.weekdays.length || offer.hour_start || offer.minimum) };
    return offerExamples(result).length ? result : null;
  }));
  return { offers: candidates.filter(offer => offer !== null), settings, now, couponWindows: couponOffers.data };
}
