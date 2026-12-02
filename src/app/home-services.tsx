'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Clock } from 'lucide-react';
import type { Service } from '@/types';
import { beauty, hair, type catalogue } from '@/lib/service-catalogue';
import SalonPhoto, { servicePhoto } from '@/components/SalonPhoto';
import ServicePreview from '@/components/ServicePreview';
import { ServiceOfferPrice } from '@/components/Offers';

export default function HomeServices({ entries, initialCategory }: { entries: ReturnType<typeof catalogue>; initialCategory?: string }) {
  const [preview, setPreview] = useState<Service | null>(null);
  const categories = ['All Services', hair, beauty, ...new Set(entries.map(entry => entry.category).filter(category => category !== hair && category !== beauty))];
  const [filter, setFilter] = useState(initialCategory === 'hair' ? hair : initialCategory === 'beauty' ? beauty : 'All Services');
  const bookingLink = (service: Service) => '/book?service=' + encodeURIComponent(service.id);

  return (
    <>
      <div className="premium-filters" role="group" aria-label="Filter services">
        {categories.map(category => <button type="button" key={category} aria-pressed={filter === category} onClick={() => setFilter(category)}>{category}</button>)}
      </div>
      <div className="premium-grid">
        {entries.filter(entry => filter === 'All Services' || entry.category === filter).map(({ id, name, description, category, service }) => (
          <article className="premium-service" key={id}>
            {service ? (
              <button type="button" className="premium-service-photo" onClick={() => setPreview(service)} aria-label={`Preview ${name}`}>
                <SalonPhoto photo={servicePhoto(name, service.catalogue_photo)} />
              </button>
            ) : <SalonPhoto photo={servicePhoto(name)} />}
            <div className="premium-service-copy">
              <p className="home-kicker">{category}</p>
              <h2>{name}</h2>
              {description && <p>{description}</p>}
              {service ? <div className="premium-service-meta">
                <span><ServiceOfferPrice service={service} placement="services" /><Clock size={15} aria-hidden="true" /> {service.duration_minutes} min</span>
                <Link href={bookingLink(service)} className="home-text-link" aria-label={`Book ${name}`}>Book Now <ArrowUpRight size={15} /></Link>
              </div> : <p className="premium-service-unavailable">Online booking unavailable</p>}
            </div>
          </article>
        ))}
      </div>
      <ServicePreview service={preview} onClose={() => setPreview(null)}>
        {preview && <Link href={bookingLink(preview)} className="home-button">Book Service <ArrowUpRight size={17} /></Link>}
      </ServicePreview>
    </>
  );
}
