import type { Metadata } from 'next';
import PublicFrame from '@/components/PublicFrame';
import { catalogue } from '@/lib/service-catalogue';
import { getServices } from '@/lib/storage';
import HomeServices from '../home-services';

export const metadata: Metadata = { title: 'Services | New Fashion Jone' };
export const dynamic = 'force-dynamic';

export default async function ServicesPage({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
  const [services, params] = await Promise.all([getServices().catch(() => null), searchParams]);
  return <PublicFrame>
    <section className="home-wrap premium-section">
      <div className="premium-page-heading">
        <p className="home-kicker">The Service Menu</p>
        <h1>Discover Your Style.</h1>
        <p>Explore our professional hair, skin, beauty and grooming services.</p>
      </div>
      {!services && <p role="status">Live prices and booking are temporarily unavailable. You can still explore our service menu.</p>}
      <HomeServices key={params.category} entries={catalogue(services ?? [])} initialCategory={params.category} />
    </section>
  </PublicFrame>;
}
