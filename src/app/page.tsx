import Link from 'next/link';
import { ArrowDown, ArrowRight, ArrowUp, ArrowUpRight, Calendar, CreditCard, HeartHandshake, Scissors, Sparkles, Users } from 'lucide-react';
import { getTwoAllowedDays } from '@/lib/timezone';
import PublicFrame from '@/components/PublicFrame';
import { HomeOffers, OfferHero } from '@/components/Offers';
import SalonPhoto, { type SalonPhotoName } from '@/components/SalonPhoto';
import { salonAddress, salonName, salonPhone } from '@/lib/salon-details';
import BookingWindow from './booking-window';
import HeroMontage from './hero-montage';
import './hero-cinema.css';
import './home-motion.css';

const categories: { title: string; photo: SalonPhotoName; category?: string; description: string }[] = [
  { title: "Men’s Grooming", photo: 'beard', category: 'hair', description: 'Sharp cuts, precise beard work and a polished finish.' },
  { title: "Women’s Styling", photo: 'layered-haircut', category: 'hair', description: 'Express your style with a cut and finish tailored to you.' },
  { title: 'Hair Treatments', photo: 'spa', category: 'hair', description: 'Nourishing care for your hair and scalp.' },
  { title: 'Skin & Beauty', photo: 'warm-towel-facial', category: 'beauty', description: 'Facials, skin care and finishing touches.' },
  { title: 'Hand & Foot Care', photo: 'manicure', category: 'beauty', description: 'Professional manicures and pedicures.' },
  { title: 'Hair Colour & Highlights', photo: 'highlights', category: 'hair', description: 'Personalized colour with depth and dimension.' },
];

const features = [
  [Scissors, 'Professional Styling'], [HeartHandshake, 'Personalized Care'],
  [Sparkles, 'Hair & Beauty Services'], [Calendar, 'Convenient Online Booking'],
  [Users, 'Unisex Salon Experience'], [CreditCard, 'Pay at Salon'],
] as const;

export const revalidate = 0;

export default function HomePage() {
  const { today, tomorrow } = getTwoAllowedDays();
  const business = {
    '@context': 'https://schema.org',
    '@type': 'HairSalon',
    name: salonName,
    ...(process.env.NEXT_PUBLIC_APP_URL ? { url: process.env.NEXT_PUBLIC_APP_URL } : {}),
    telephone: salonPhone,
    address: salonAddress,
  };

  return (
    <PublicFrame home>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(business).replace(/</g, '\\u003c') }} />
      <div className="home-scroll-progress" aria-hidden="true" />
      <a href="#home-top" className="home-back-top" aria-label="Back to top"><ArrowUp size={19} aria-hidden="true" /></a>
      <section className="home-hero premium-hero">
        <HeroMontage />
        <div className="cinema-ambient" aria-hidden="true"><span /><span /><span /></div>
        <div className="home-wrap premium-hero-inner">
          <div className="home-hero-copy">
            <p className="home-kicker">New Fashion Jone · Unisex Salon</p>
            <h1><span>Your Style.</span><br /><em>Our Signature.</em></h1>
            <p className="home-intro">Experience expert hair styling, beauty treatments and professional grooming designed for him and her.</p>
            <div className="home-hero-actions">
              <Link href="/book" className="home-button">Book Appointment <ArrowUpRight size={18} /></Link>
              <Link href="/services" className="home-button home-button-outline">Explore Services <ArrowRight size={17} /></Link>
            </div>
            <p className="premium-hero-note">Premium care · Professional styling · Personalized experience</p>
          </div>
          <a href="#services" className="premium-scroll" aria-label="Scroll to the service showcase"><ArrowDown size={19} /></a>
        </div>
      </section>
      <div className="home-wrap"><OfferHero /></div>
      <HomeOffers />
      <section className="home-wrap home-window" aria-label="Booking availability">
        <div className="home-window-icon"><Calendar size={24} aria-hidden="true" /></div>
        <BookingWindow today={today.shortFormatted} tomorrow={tomorrow.shortFormatted} />
      </section>
      <section id="services" className="home-wrap premium-section">
        <div className="home-section-heading">
          <div><p className="home-kicker">The Service Menu</p><h2>Expert Care. Exceptional Style.</h2></div>
          <Link href="/services" className="home-text-link">View All Services <ArrowUpRight size={17} /></Link>
        </div>
        <div className="premium-grid">
          {categories.map(({ title, description, photo, category }) => (
            <Link key={title} className="premium-showcase" href={category ? `/services?category=${category}` : '/services'}>
              <SalonPhoto photo={photo} decorative />
              <div><h3>{title}</h3><p>{description}</p><span>Explore Services <ArrowUpRight size={15} /></span></div>
            </Link>
          ))}
        </div>
      </section>
      <section id="gallery" className="premium-story">
        <div className="home-wrap premium-split">
          <SalonPhoto photo="unisex-studio" />
          <div><p className="home-kicker">The Salon Experience</p><h2>More Than a Salon.</h2>
            <p>At New Fashion Jone, we believe personal style deserves professional care and attention.</p>
            <ul className="premium-features">{features.map(([Icon, label]) => <li key={label}><Icon size={20} aria-hidden="true" />{label}</li>)}</ul>
            <Link href="/about" className="home-text-link">About Us <ArrowUpRight size={17} /></Link>
            <Link href="/gallery" className="home-text-link">Explore the Gallery <ArrowUpRight size={17} /></Link>
          </div>
        </div>
      </section>
      <section id="visit" className="home-wrap premium-section premium-visit">
        <div><p className="home-kicker">Visit Us in Agarpara</p><h2>See you in the chair.</h2></div>
        <Link href="/contact" className="home-button home-button-outline">Plan Your Visit <ArrowUpRight size={17} /></Link>
      </section>
    </PublicFrame>
  );
}
