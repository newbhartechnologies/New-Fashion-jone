import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowUpRight, Clock, MapPin, Phone } from 'lucide-react';
import PublicFrame from '@/components/PublicFrame';
import { salonAddress, salonDirections, salonName, salonPhone, salonPhoneHref } from '@/lib/salon-details';
import { getSettings } from '@/lib/storage';
import { publicClosures, salonStatus } from '@/lib/store-closures';
import { formatDateISO, formatTime12h } from '@/lib/timezone';

export const metadata: Metadata = { title: 'Contact | New Fashion Jone' };
export const dynamic = 'force-dynamic';

export default async function ContactPage() {
  const now = new Date();
  const [settings, closures] = await Promise.allSettled([getSettings(), publicClosures(formatDateISO(now))]);
  const hours = settings.status === 'fulfilled' ? settings.value : null;
  const closureDays = closures.status === 'fulfilled' ? closures.value : null;
  const status = hours && closureDays ? salonStatus(closureDays, hours, now) : null;
  const temporarilyClosed = status && closureDays?.some(closure => closure.date === status.today);

  return <PublicFrame>
    <section className="home-wrap premium-section premium-split premium-contact">
      <div className="premium-page-heading"><p className="home-kicker">Visit the Salon</p><h1>Let’s Create Your Next Look.</h1>
        <p>Find us on N Station Road in Agarpara.</p>
        <Link href="/book" className="home-button">Book Appointment <ArrowUpRight size={17} /></Link>
      </div>
      <div className="premium-contact-card">
        <p className="premium-status" data-open={status?.open}>{status ? temporarilyClosed ? 'Temporarily Closed' : status.open ? 'Open Now' : 'Closed' : 'Live status unavailable'}</p>
        <h2>{salonName}</h2>
        <address><MapPin size={20} aria-hidden="true" /> {salonAddress}</address>
        <p><Phone size={20} aria-hidden="true" /> <a href={salonPhoneHref}>{salonPhone}</a></p>
        <p><Clock size={20} aria-hidden="true" /> {hours ? `${formatTime12h(hours.opening_time)} – ${formatTime12h(hours.closing_time)}` : 'Call to confirm opening hours'}</p>
        <div className="home-hero-actions">
          <a className="home-button home-button-outline" href={salonPhoneHref}>Call Salon</a>
          <a className="home-button home-button-outline" href={salonDirections}>Get Directions <ArrowUpRight size={16} /></a>
        </div>
      </div>
    </section>
  </PublicFrame>;
}
