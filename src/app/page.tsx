import Link from 'next/link';
import { ArrowRight, Calendar, Clock, MapPin, Phone, Scissors, ShieldCheck, Star } from 'lucide-react';
import { getServices } from '@/lib/storage';
import { getTwoAllowedDays } from '@/lib/timezone';
import BookingWindow from './booking-window';
import './studio.css';

export const revalidate = 0; // Dynamic rendering

export default async function HomePage() {
  const services = await getServices().catch(() => null);
  const { today, tomorrow } = getTwoAllowedDays();

  return (
    <div className="studio">
      <header className="studio-header">
        <div className="studio-container studio-header-inner">
          <div>
            <span className="studio-eyebrow">Grooming &amp; Style</span>
            <p className="studio-brand">New Fashion jone</p>
          </div>
          <div className="studio-header-actions">
            <span className="studio-rating">
              <Star size={13} fill="currentColor" aria-hidden="true" /> 4.9 · 1.2k
            </span>
            <Link href="/book" className="studio-button studio-book">Book Now</Link>
          </div>
        </div>
      </header>

      <main>
        <section className="studio-hero">
          <div className="studio-container">
            <p className="studio-eyebrow">Instant Salon Appointments</p>
            <h1>Look Sharp.<br />Skip the Waiting Line.</h1>
            <p className="studio-hero-copy">Book precision haircuts, beard trims, and revitalizing facials for today or tomorrow in under 60 seconds.</p>
            <Link href="/book" className="studio-button">
              Book Your Appointment <ArrowRight size={18} aria-hidden="true" />
            </Link>
          </div>
        </section>

        <section className="studio-window" aria-label="Live booking window">
          <div className="studio-container studio-window-inner">
            <Calendar className="studio-icon" size={25} aria-hidden="true" />
            <BookingWindow today={today.shortFormatted} tomorrow={tomorrow.shortFormatted} />
          </div>
        </section>

        <section className="studio-container studio-services">
          <h2>Featured Services</h2>
          <div className="studio-grid">
            {services === null && <p>Services are temporarily unavailable.</p>}
            {services?.map((service) => (
              <article key={service.id} className="studio-card">
                <div className="studio-card-top">
                  <span className="studio-card-icon"><Scissors size={22} aria-hidden="true" /></span>
                  <span className="studio-price">₹{service.price}</span>
                </div>
                <h3>{service.name}</h3>
                <p>{service.description}</p>
                <div className="studio-card-bottom">
                  <span className="studio-duration">
                    <Clock size={16} aria-hidden="true" /> {service.duration_minutes} mins
                  </span>
                  <Link href={`/book?service=${service.id}`} className="studio-button studio-select" aria-label={`Select ${service.name}`}>
                    Select <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="studio-trust" aria-label="Studio standards">
          <div className="studio-container studio-trust-inner">
            <div>
              <ShieldCheck className="studio-icon" size={25} aria-hidden="true" />
              <div><h2>Sanitized Tools</h2><p>Sterilized for each guest</p></div>
            </div>
            <div>
              <Clock className="studio-icon" size={25} aria-hidden="true" />
              <div><h2>Zero Wait Time</h2><p>Guaranteed slot timing</p></div>
            </div>
          </div>
        </section>
      </main>

      <footer className="studio-footer">
        <div className="studio-container studio-footer-inner">
          <address><MapPin size={17} aria-hidden="true" /> N Station Rd, Agarpara, Panihati, West Bengal, Kolkata – 700109</address>
          <a href="tel:+9182401998015"><Phone size={17} aria-hidden="true" /> +91 82401998015</a>
          <span><Clock size={17} aria-hidden="true" /> Daily · 10:00 AM – 09:00 PM</span>
          <Link href="/admin/login">Admin Login</Link>
        </div>
      </footer>
    </div>
  );
}
