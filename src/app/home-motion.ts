const revealTargets = '.home-window, .home-section-heading, .home-service, .home-photo-grid li, .home-visit > *';

export function bindHomeMotion(root: HTMLElement, hero: HTMLElement) {
  const pointerMedia = window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
  let scrollFrame = 0;
  let pointerFrame = 0;
  let lastTarget: HTMLElement | null = null;

  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      (entry.target as HTMLElement).dataset.motionVisible = String(entry.isIntersecting);
    }
  }, { threshold: 0.08 });
  root.querySelectorAll(revealTargets).forEach(element => observer.observe(element));

  function updateScroll() {
    scrollFrame = 0;
    const scroll = window.scrollY;
    const distance = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    root.style.setProperty('--home-scroll-progress', String(Math.max(0, Math.min(1, scroll / distance))));
    root.style.setProperty('--home-scroll-depth', String(Math.max(0, Math.min(1, scroll / Math.max(1, hero.offsetHeight)))));
    root.dataset.homeScrolled = String(scroll > 18);
    root.dataset.showBackTop = String(scroll > hero.offsetHeight * 0.85);
  }

  function queueScroll() {
    if (!scrollFrame) scrollFrame = requestAnimationFrame(updateScroll);
  }

  function clearPointer() {
    cancelAnimationFrame(pointerFrame);
    lastTarget?.removeAttribute('data-motion-pointed');
    lastTarget = null;
  }

  function movePointer(event: PointerEvent) {
    if (!pointerMedia.matches || event.pointerType !== 'mouse' || root.dataset.motionEnabled !== 'true') return;
    const origin = event.target instanceof Element ? event.target : null;
    const target = origin?.closest<HTMLElement>('.home-service, .home-button, .home-hero') ?? null;
    cancelAnimationFrame(pointerFrame);
    pointerFrame = requestAnimationFrame(() => {
      if (lastTarget !== target) clearPointer();
      if (!target) return;
      const bounds = target.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const x = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
      const y = Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height));
      target.style.setProperty('--motion-x', `${x * 100}%`);
      target.style.setProperty('--motion-y', `${y * 100}%`);
      target.style.setProperty('--motion-tilt-x', `${(y - 0.5) * -5}deg`);
      target.style.setProperty('--motion-tilt-y', `${(x - 0.5) * 5}deg`);
      target.style.setProperty('--motion-pull-x', `${(x - 0.5) * 7}px`);
      target.style.setProperty('--motion-pull-y', `${(y - 0.5) * 7}px`);
      target.dataset.motionPointed = 'true';
      lastTarget = target;
    });
  }

  window.addEventListener('scroll', queueScroll, { passive: true });
  window.addEventListener('resize', queueScroll);
  root.addEventListener('pointermove', movePointer, { passive: true });
  root.addEventListener('pointerleave', clearPointer);
  pointerMedia.addEventListener('change', clearPointer);
  const size = new ResizeObserver(queueScroll);
  size.observe(root);
  updateScroll();

  return () => {
    observer.disconnect();
    size.disconnect();
    cancelAnimationFrame(scrollFrame);
    cancelAnimationFrame(pointerFrame);
    window.removeEventListener('scroll', queueScroll);
    window.removeEventListener('resize', queueScroll);
    root.removeEventListener('pointermove', movePointer);
    root.removeEventListener('pointerleave', clearPointer);
    pointerMedia.removeEventListener('change', clearPointer);
    clearPointer();
    delete root.dataset.homeScrolled;
    delete root.dataset.showBackTop;
  };
}
