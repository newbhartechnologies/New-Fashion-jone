import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import PublicFrame from '@/components/PublicFrame';
import SalonBrand from '@/components/SalonBrand';
import SalonPhoto from '@/components/SalonPhoto';

export const metadata: Metadata = { title: 'About Us | New Fashion Jone' };

export default function AboutPage() {
  return <PublicFrame>
    <section className="home-wrap premium-section premium-split premium-about">
      <figure><SalonPhoto photo="unisex-studio" /><figcaption>Illustrative salon photography</figcaption></figure>
      <div className="premium-page-heading">
        <p className="home-kicker">Our Salon in Agarpara</p>
        <h1>Where Style Meets Confidence.</h1>
        <p>New Fashion Jone is a unisex salon for hair styling, grooming, skin care and beauty. From a regular trim to a new colour, our services are designed around your personal style.</p>
        <p>Explore the menu, choose a time that works for you, and pay at the salon.</p>
        <div className="premium-about-brand"><img src="/brand/silhouettes.webp" alt="Gold salon silhouettes and scissors" width={62} height={72} /><SalonBrand /></div>
        <Link href="/book" className="home-button">Book Appointment <ArrowUpRight size={17} /></Link>
      </div>
    </section>
  </PublicFrame>;
}
