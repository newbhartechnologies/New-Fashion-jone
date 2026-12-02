'use client';

import { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import SalonPhoto, { salonPhotos, type SalonPhotoName } from '@/components/SalonPhoto';

const groups: Record<string, SalonPhotoName[]> = {
  Haircuts: ['haircut', 'layered-haircut', 'comb'],
  'Men’s Grooming': ['beard', 'shaving'],
  'Women’s Styling': ['blowout', 'straightening'],
  'Hair Colour': ['highlights', 'color'],
  'Skin & Beauty': ['warm-towel-facial', 'manicure', 'pedicure', 'threading'],
  'Salon Interior': ['unisex-studio', 'salon-chair', 'wash-station', 'entrance'],
};

export default function HomeGallery() {
  const [filter, setFilter] = useState('All Photos');
  const [index, setIndex] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const photos = groups[filter] ?? Object.values(groups).flat();
  const photo = photos[index] ?? photos[0];
  function move(delta: number) {
    setIndex(current => (current + delta + photos.length) % photos.length);
  }

  return <>
    <div className="premium-filters" role="group" aria-label="Filter gallery">
      {['All Photos', ...Object.keys(groups)].map(group => <button type="button" key={group} aria-pressed={group === filter}
        onClick={() => { setFilter(group); setIndex(0); }}>{group}</button>)}
    </div>
    <ul className="premium-gallery">
      {photos.map((name, position) => <li key={name}><button type="button" onClick={() => { setIndex(position); dialog.current?.showModal(); }}>
        <SalonPhoto photo={name} decorative /><span>{salonPhotos[name]}</span>
      </button></li>)}
    </ul>
    <dialog ref={dialog} className="gallery-lightbox" aria-label="Salon photograph" onKeyDown={event => {
      if (event.key === 'ArrowLeft') move(-1);
      if (event.key === 'ArrowRight') move(1);
    }}>
      <div className="gallery-lightbox-controls">
        <button type="button" aria-label="Previous photo" onClick={() => move(-1)}><ChevronLeft /></button>
        <button type="button" aria-label="Next photo" onClick={() => move(1)}><ChevronRight /></button>
        <button type="button" aria-label="Close gallery" onClick={() => dialog.current?.close()}><X /></button>
      </div>
      <figure onTouchStart={event => { const touch = event.touches[0]; origin.current = { x: touch.clientX, y: touch.clientY }; }}
        onTouchCancel={() => { origin.current = null; }} onTouchEnd={event => {
          const start = origin.current;
          origin.current = null;
          if (!start) return;
          const touch = event.changedTouches[0];
          const dx = touch.clientX - start.x;
          if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(touch.clientY - start.y)) move(dx < 0 ? 1 : -1);
        }}>
        <SalonPhoto photo={photo} eager />
        <figcaption aria-live="polite">{salonPhotos[photo]} · {index + 1} of {photos.length}</figcaption>
      </figure>
    </dialog>
  </>;
}
