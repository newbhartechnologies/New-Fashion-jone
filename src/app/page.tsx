import Link from 'next/link';
import { ArrowRight, ArrowUp, ArrowUpRight, Calendar, Clock, MapPin, Phone, Scissors } from 'lucide-react';
import { getServices } from '@/lib/storage';
import { getTwoAllowedDays } from '@/lib/timezone';
import HomeGallery from './home-gallery';
import HomeServices from './home-services';
import BookingWindow from './booking-window';
import './home.css';
import './hero-cinema.css';
import './home-motion.css';
import HeroMontage from './hero-montage';
import HomeMobileNav from './home-mobile-nav';

export const revalidate = 0;

export default async function HomePage() {
  const services = await getServices().catch(() => null);
  const { today, tomorrow } = getTwoAllowedDays();

  return (
    <div className="salon-home" id="home-top">
      <div className="home-scroll-progress" aria-hidden="true" />
      <header className="home-wrap home-header">
        <Link href="/" className="home-brand">
          <Scissors aria-hidden="true" size={24} />
          <span>New Fashion Jone<span className="home-brand-detail">Salon · Agarpara</span></span>
        </Link>
        <nav className="home-nav" aria-label="Main navigation">
          <a href="#services">Services</a>
          <a href="#gallery">Gallery</a>
          <a href="#visit">Visit us</a>
        </nav>
        <Link href="/book" className="home-button home-button-outline">Book now <ArrowUpRight size={16} aria-hidden="true" /></Link>
        <HomeMobileNav />
      </header>
      <a href="#home-top" className="home-back-top" aria-label="Back to top"><ArrowUp size={19} aria-hidden="true" /></a>

      <main>
        <section className="home-wrap home-hero">
          <div className="cinema-ambient" aria-hidden="true"><span /><span /><span /></div>
          <div className="home-hero-copy">
            <p className="home-kicker">Haircuts · Beard trims · Facials</p>
            <h1><span>A fresh cut.</span><br /><em>A sharper you.</em></h1>
            <p className="home-intro">Pick your service, choose a time, and we’ll have a chair ready for you in Agarpara.</p>
            <div className="home-hero-actions">
              <Link href="/book" className="home-button">Book an appointment <ArrowUpRight size={18} aria-hidden="true" /></Link>
              <a href="#services" className="home-text-link">Explore services <ArrowRight size={17} aria-hidden="true" /></a>
            </div>
          </div>

          <HeroMontage />
        </section>

        <section className="home-wrap home-window" aria-label="Booking availability">
          <div className="home-window-icon"><Calendar size={24} aria-hidden="true" /></div>
          <BookingWindow today={today.shortFormatted} tomorrow={tomorrow.shortFormatted} />
        </section>

        <section className="home-services" id="services" aria-labelledby="home-services-heading">
          <div className="home-wrap">
            <div className="home-section-heading">
              <div>
                <p className="home-kicker">The service menu</p>
                <h2 id="home-services-heading">Find your next look.</h2>
              </div>
              <p>Expert grooming, tailored to you.</p>
            </div>
            <HomeServices services={services ?? []} />
          </div>
        </section>

        <section className="home-wrap home-gallery" id="gallery" aria-labelledby="home-gallery-heading">
          <div className="home-section-heading">
            <div>
              <p className="home-kicker">Cuts, care, and craft</p>
              <h2 id="home-gallery-heading">The grooming edit.</h2>
            </div>
          </div>
          <HomeGallery />
        </section>

        <section className="home-wrap home-visit" id="visit" aria-labelledby="home-visit-heading">
          <div>
            <p className="home-kicker">Visit us</p>
            <h2 id="home-visit-heading">See you in the chair.</h2>
            <Link href="/book" className="home-button">Book an appointment <ArrowUpRight size={18} aria-hidden="true" /></Link>
          </div>
          <div className="home-contact">
            <address><MapPin size={20} aria-hidden="true" /> N Station Rd, Agarpara, Panihati, West Bengal, Kolkata – 700109</address>
            <a href="tel:+9182401998015"><Phone size={20} aria-hidden="true" /> +91 82401998015</a>
            <p><Clock size={20} aria-hidden="true" /> Daily · 10:00 AM – 09:00 PM</p>
          </div>
        </section>
      </main>

      <footer className="home-wrap home-footer">
        <span>&copy; New Fashion jone Salon</span>
        <Link href="/admin/login">Admin login</Link>
      </footer>
    </div>
  );
}
