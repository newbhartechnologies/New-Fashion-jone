'use client';

import { Menu } from 'lucide-react';
import type { MouseEvent } from 'react';

function closeMenu(event: MouseEvent<HTMLAnchorElement>) {
  event.currentTarget.closest('details')?.removeAttribute('open');
}

export default function HomeMobileNav() {
  return (
    <details className="home-mobile-nav">
      <summary aria-label="Main navigation"><Menu aria-hidden="true" /></summary>
      <nav aria-label="Mobile navigation">
        <a href="#services" onClick={closeMenu}>Services</a>
        <a href="#gallery" onClick={closeMenu}>Gallery</a>
        <a href="#visit" onClick={closeMenu}>Visit us</a>
      </nav>
    </details>
  );
}
