(() => {
  const root = document.documentElement;
  root.setAttribute('data-8b-live', '');
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduced) {
    root.setAttribute('data-8b-splash', '1');
    const timer = window.setTimeout(() => {
      root.removeAttribute('data-8b-splash');
      const splash = document.getElementById('ea-splash');
      if (splash) splash.hidden = true;
    }, 4000);
    root.addEventListener('ea:splash-claimed', () => window.clearTimeout(timer), { once: true });
  }
})();
