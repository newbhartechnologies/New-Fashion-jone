'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import type { Service } from '@/types';
import SalonPhoto, { servicePhoto } from './SalonPhoto';

export default function ServicePreview({ service, onClose, children }: {
  service: Service | null;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const closeTimer = useRef<number | null>(null);
  const open = service !== null;

  function closePreview() {
    const element = dialog.current;
    if (!element?.open || closeTimer.current !== null) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      element.close();
      return;
    }
    element.dataset.previewClosing = 'true';
    closeTimer.current = window.setTimeout(() => {
      element.close();
      delete element.dataset.previewClosing;
      closeTimer.current = null;
    }, 320);
  }

  useEffect(() => () => {
    if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
  }, []);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);

  return (
    <dialog className="service-preview" ref={dialog} aria-labelledby="service-preview-title" onClose={onClose}
      onCancel={event => { event.preventDefault(); closePreview(); }}>
      {service && (
        <>
          <button type="button" className="service-preview-close" aria-label="Close service preview" onClick={closePreview}>
            <X size={20} aria-hidden="true" />
          </button>
          <SalonPhoto key={service.id} photo={servicePhoto(service.name, service.catalogue_photo)} eager />
          <div className="service-preview-copy">
            <h2 id="service-preview-title">{service.name}</h2>
            <p>{service.description}</p>
            <p className="service-preview-meta"><strong className="salon-price">₹{service.price}</strong><span>{service.duration_minutes} min</span></p>
            {children}
          </div>
        </>
      )}
    </dialog>
  );
}
