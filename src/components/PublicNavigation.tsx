'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowUpRight, Gift, Menu } from 'lucide-react';
import { useEffect, useRef } from 'react';
import SalonBrand from './SalonBrand';
import { useOffers } from './Offers';

export const publicLinks = [['/', 'Home'], ['/services', 'Services'], ['/about', 'About Us'], ['/gallery', 'Gallery'], ['/contact', 'Contact']] as const;

export default function PublicNavigation() {
  const pathname = usePathname();
  const { offers, settings } = useOffers();
  const header = useRef<HTMLElement>(null);
  const menu = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    function update() {
      if (header.current) header.current.dataset.scrolled = String(window.scrollY > 20);
    }
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);

  const visibleLinks = settings.nav && offers.some(offer => offer.display.page) ? [...publicLinks, ['/offers', 'Offers']] : publicLinks;
  const links = visibleLinks.map(([href, label]) => (
    <Link key={href} href={href} aria-current={pathname === href ? 'page' : undefined}
      onClick={() => menu.current?.removeAttribute('open')}>{href === '/offers' && <Gift className="offer-nav-icon" size={15} aria-hidden="true" />}{label}</Link>
  ));

  return (
    <header className="public-header" ref={header}>
      <div className="home-wrap public-header-inner">
        <Link href="/" className="public-brand" onClick={() => menu.current?.removeAttribute('open')}><SalonBrand variant="horizontal" /></Link>
        <nav className="public-desktop-nav" aria-label="Main navigation">{links}</nav>
        <Link href="/book" className="home-button public-header-book">Book Appointment <ArrowUpRight size={16} /></Link>
        <details ref={menu} className="public-menu" onKeyDown={event => {
          if (event.key === 'Escape') {
            menu.current?.removeAttribute('open');
            menu.current?.querySelector('summary')?.focus();
          }
        }}>
          <summary aria-label="Open navigation"><Menu size={24} aria-hidden="true" /></summary>
          <nav aria-label="Mobile navigation">{links}<Link href="/book" onClick={() => menu.current?.removeAttribute('open')}>Book Appointment</Link></nav>
        </details>
      </div>
    </header>
  );
}
