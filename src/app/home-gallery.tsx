'use client';

import { useState } from 'react';
import SalonPhoto, { salonPhotos, type SalonPhotoName } from '@/components/SalonPhoto';

const photos = Object.keys(salonPhotos) as SalonPhotoName[];

export default function HomeGallery() {
  const [expanded, setExpanded] = useState(false);

  return (
    <>
      <ul className="home-photo-grid" id="grooming-photos" data-expanded={expanded}>
        {photos.map(photo => <li key={photo}><SalonPhoto photo={photo} /></li>)}
      </ul>
      <button type="button" className="home-gallery-toggle home-button home-button-outline"
        aria-expanded={expanded} aria-controls="grooming-photos" onClick={() => setExpanded(!expanded)}>
        {expanded ? 'Show fewer photos' : 'View Gallery'}
      </button>
    </>
  );
}
