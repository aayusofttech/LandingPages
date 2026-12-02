const htrack = document.getElementById('htrack');
if (htrack) {
  htrack.addEventListener('wheel', (e) => {
    // Only intercept explicit horizontal wheel or Shift+wheel so vertical page scroll stays untouched
    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : (e.shiftKey ? e.deltaY : 0);
    if (delta !== 0) {
      e.preventDefault();
      htrack.scrollLeft += delta;
    }
  }, { passive: false });
}


// ---------------------
if (htrack) {
  let isDown = false;
  let startX = 0;
  let scrollStart = 0;
  let moved = false;

  htrack.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    isDown = true;
    moved = false;
    startX = e.clientX;
    scrollStart = htrack.scrollLeft;
    htrack.style.scrollSnapType = 'none';
    htrack.style.cursor = 'grabbing';
  });

  window.addEventListener('pointermove', (e) => {
    if (!isDown) return;
    const dx = e.clientX - startX;
    if (Math.abs(dx) > 4) moved = true;
    htrack.scrollLeft = scrollStart - dx;
  });

  window.addEventListener('pointerup', () => {
    if (!isDown) return;
    isDown = false;
    htrack.style.cursor = '';
    htrack.style.scrollSnapType = 'x mandatory';
    if (moved) {
      const preventClick = (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
      };
      htrack.addEventListener('click', preventClick, { capture: true, once: true });
      setTimeout(() => htrack.removeEventListener('click', preventClick, { capture: true }), 50);
    }
  });
}