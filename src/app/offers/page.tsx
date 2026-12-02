import type { Metadata } from 'next';
import PublicFrame from '@/components/PublicFrame';
import { OffersCatalogue } from '@/components/Offers';

export const metadata: Metadata = { title: 'Exclusive Salon Offers | New Fashion Jone' };

export default function OffersPage() {
  return <PublicFrame><section className="home-wrap premium-section">
    <div className="premium-page-heading"><h1>Exclusive Salon Offers</h1>
      <p>Your favourite salon services, now with exceptional savings.</p></div>
    <OffersCatalogue />
  </section></PublicFrame>;
}
