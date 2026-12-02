import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import PublicNavigation from './PublicNavigation';
import { FloatingOffers } from './Offers';
import SalonBrand from './SalonBrand';
import { salonAddress, salonPhone, salonPhoneHref } from '@/lib/salon-details';
import '@/app/home.css';

export default function PublicFrame({ children, home = false }: { children: React.ReactNode; home?: boolean }) {
  return (
    <div className="salon-home premium-site" id="home-top" data-home={home}>
      <a className="public-skip" href="#main-content">Skip to content</a>
      <PublicNavigation />
      <main id="main-content">{children}</main>
      <footer className="premium-footer">
        <div className="home-wrap premium-footer-grid">
          <div><Link href="/" className="premium-footer-brand"><SalonBrand variant="horizontal" /></Link><p>Professional hair, skin and grooming services in Agarpara.</p></div>
          <nav aria-label="Footer navigation">
            <Link href="/services">Services</Link><Link href="/about">About Us</Link><Link href="/gallery">Gallery</Link><Link href="/contact">Contact</Link>
          </nav>
          <nav aria-label="Service categories">
            <Link href="/services?category=hair">Hair Services</Link><Link href="/services?category=beauty">Skin &amp; Beauty</Link>
          </nav>
          <div><address>{salonAddress}</address><a href={salonPhoneHref}>{salonPhone}</a><p><Link href="/contact">Salon hours and status</Link></p>
            <Link className="home-button home-button-outline mt-4" href="/book">Book Appointment <ArrowUpRight size={16} /></Link>
          </div>
        </div>
        <div className="home-wrap premium-footer-end"><span>© {new Date().getFullYear()} New Fashion Jone</span><Link href="/admin/login">Admin login</Link></div>
      </footer>
      <Link href="/book" className="home-button public-mobile-book">Book Appointment <ArrowUpRight size={16} /></Link>
      <FloatingOffers />
    </div>
  );
}
