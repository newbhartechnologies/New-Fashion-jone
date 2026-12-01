'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Clock } from 'lucide-react';
import type { Service } from '@/types';
import SalonPhoto, { servicePhoto } from '@/components/SalonPhoto';
import ServicePreview from '@/components/ServicePreview';

export default function HomeServices({ services }: { services: Service[] }) {
  const [preview, setPreview] = useState<Service | null>(null);
  const bookingLink = (service: Service) => '/book?service=' + encodeURIComponent(service.id);

  return (
    <>
      <div className="home-grid">
        {!services.length && <p>Services are temporarily unavailable.</p>}
        {services.map(service => (
          <article className="home-service home-editorial-service" key={service.id}>
            <button type="button" className="home-service-image" onClick={event => { event.currentTarget.focus(); setPreview(service); }} aria-label={`Preview ${service.name}`}>
              <SalonPhoto photo={servicePhoto(service.name)} />
            </button>
            <div className="home-service-body">
              <div className="home-service-top"><h3>{service.name}</h3><strong className="home-price salon-price">₹{service.price}</strong></div>
              <p>{service.description}</p>
              <div className="home-service-bottom">
                <span><Clock size={16} aria-hidden="true" /> {service.duration_minutes} min</span>
                <Link href={bookingLink(service)} className="home-text-link" aria-label={`Book ${service.name}`}>Book Service <ArrowUpRight size={17} aria-hidden="true" /></Link>
              </div>
            </div>
          </article>
        ))}
      </div>
      <ServicePreview service={preview} onClose={() => setPreview(null)}>
        {preview && <Link href={bookingLink(preview)} className="home-button">Book Service <ArrowUpRight size={17} aria-hidden="true" /></Link>}
      </ServicePreview>
    </>
  );
}
