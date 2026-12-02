'use client';

import { useEffect, useRef, useState } from 'react';
import { Pause, Play, Scissors } from 'lucide-react';
import { bindHomeMotion } from './home-motion';

const slides = [
  { src: '/salon/layered-haircut.webp', label: 'Layered haircut', width: 460, height: 460 },
  { src: '/studio-detail.webp', label: 'Short haircut', width: 520, height: 780 },
  { src: '/salon/beard.webp', label: 'Beard trim', width: 460, height: 460 },
  { src: '/salon/warm-towel-facial.webp', label: 'Facial treatment', width: 460, height: 460 },
];

export default function HeroMontage() {
  const visual = useRef<HTMLDivElement>(null);
  const swipeStart = useRef<{ x: number; y: number } | null>(null);
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [visible, setVisible] = useState(false);
  const [tabVisible, setTabVisible] = useState(false);
  const [reduced, setReduced] = useState(true);
  const motionEnabled = tabVisible && !paused && !reduced;
  const running = visible && motionEnabled;

  useEffect(() => {
    const hero = visual.current?.closest<HTMLElement>('.home-hero');
    const root = hero?.closest<HTMLElement>('.salon-home');
    const availability = root?.querySelector('.home-window');
    if (!hero || !root) return;
    const unbind = bindHomeMotion(root, hero);

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncPreference = () => setReduced(motion.matches);
    const syncVisibility = () => setTabVisible(document.visibilityState === 'visible');
    const inView = new Set<Element>();
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) inView.add(entry.target);
        else inView.delete(entry.target);
      }
      setVisible(inView.size > 0);
    });

    observer.observe(hero);
    if (availability) observer.observe(availability);
    syncPreference();
    syncVisibility();
    motion.addEventListener('change', syncPreference);
    document.addEventListener('visibilitychange', syncVisibility);

    return () => {
      unbind();
      observer.disconnect();
      motion.removeEventListener('change', syncPreference);
      document.removeEventListener('visibilitychange', syncVisibility);
    };
  }, []);

  useEffect(() => {
    const root = visual.current?.closest<HTMLElement>('.salon-home');
    if (!root) return;
    root.dataset.cinemaRunning = String(running);
    root.dataset.motionEnabled = String(motionEnabled);
    return () => {
      delete root.dataset.cinemaRunning;
      delete root.dataset.motionEnabled;
    };
  }, [running, motionEnabled]);

  useEffect(() => {
    if (!running) return;
    const next = window.setTimeout(() => setActive(index => (index + 1) % slides.length), 5000);
    return () => window.clearTimeout(next);
  }, [active, running]);

  return (
    <div ref={visual} className="cinema-visual">
      <div className="home-montage"
        onTouchStart={event => {
          const touch = event.touches[0];
          swipeStart.current = event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
        }}
        onTouchCancel={() => { swipeStart.current = null; }}
        onTouchEnd={event => {
          const start = swipeStart.current;
          swipeStart.current = null;
          if (!start) return;
          const touch = event.changedTouches[0];
          const shift = touch.clientX - start.x;
          if (Math.abs(shift) > 38 && Math.abs(shift) > Math.abs(touch.clientY - start.y) * 1.4) {
            setActive(index => (index + (shift < 0 ? 1 : -1) + slides.length) % slides.length);
          }
        }}>
        <div className="home-photo home-photo-main">
          <picture>
            <source media="(max-width: 640px)" srcSet="/salon/campaign-mobile.webp" />
            <img src="/salon/campaign.webp" alt="Illustrative salon campaign with two models" width={1536} height={1024} fetchPriority="high" />
          </picture>
        </div>
        <div className="home-photo home-photo-detail">
          {slides.map((slide, index) => (
            <img key={slide.src} src={slide.src} width={slide.width} height={slide.height} decoding="async"
              alt={slide.label} aria-hidden={index !== active} data-active={index === active} />
          ))}
        </div>
        <span className="home-scissors" aria-hidden="true"><Scissors size={42} strokeWidth={1.25} /></span>
      </div>
      <div className="cinema-controls">
        <div className="cinema-indicators" role="group" aria-label="Grooming photographs">
          {slides.map((slide, index) => (
            <button key={slide.src} type="button" aria-label={`Show ${slide.label.toLowerCase()}`}
              aria-pressed={index === active} onClick={() => setActive(index)} />
          ))}
        </div>
        {!reduced && <button className="cinema-pause" type="button" onClick={() => setPaused(value => !value)}
          aria-label={paused ? 'Resume hero motion' : 'Pause hero motion'}>
          {paused ? <Play size={15} aria-hidden="true" /> : <Pause size={15} aria-hidden="true" />}
        </button>}
      </div>
    </div>
  );
}
