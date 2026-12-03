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


// MPA 
(function initSamaMargDiorama() {
  const mapEl = document.getElementById('yatraMap');
  const canvas = document.getElementById('mapTrafficCanvas');
  if (!mapEl || !canvas) return;
  const ctx = canvas.getContext('2d');

  // Exact road geometry matching the 600x220 SVG paths
  const roadPaths = [
    { d: 'M0 60 C120 40 200 90 340 70 S520 30 600 50', width: 14 },
    { d: 'M0 130 C100 120 230 160 360 120 S520 100 600 140', width: 15 },
    { d: 'M80 0 C90 80 60 150 100 220', width: 11 },
    { d: 'M250 0 C240 70 290 140 260 220', width: 12 },
    { d: 'M420 0 C440 90 400 140 430 220', width: 13 },
    { d: 'M0 190 L600 170', width: 12 },
    { d: 'M520 0 L480 220', width: 11 }
  ];

  // Sample SVG paths into smooth polyline lookup tables
  const svgNS = 'http://www.w3.org/2000/svg';
  const tempSvg = document.createElementNS(svgNS, 'svg');
  const sampledRoads = roadPaths.map((r) => {
    const p = document.createElementNS(svgNS, 'path');
    p.setAttribute('d', r.d);
    tempSvg.appendChild(p);
    const len = p.getTotalLength();
    const steps = 90;
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const pt = p.getPointAtLength((i / steps) * len);
      pts.push({ x: pt.x / 600, y: pt.y / 220 });
    }
    return { pts, len, width: r.width };
  });

  // Vehicle specs: car, truck, bike, cycle
  const vehicleTypes = [
    { type: 'car',   len: 13, wid: 5.5, speed: [0.065, 0.095], color: '#d8c39e', cabin: '#1c1f26' },
    { type: 'truck', len: 21, wid: 7.0, speed: [0.042, 0.062], color: '#b89456', cabin: '#25211b' },
    { type: 'bike',  len: 8.5, wid: 3.2, speed: [0.095, 0.135], color: '#f3ede2', cabin: '#c9a96e' },
    { type: 'cycle', len: 7.0, wid: 2.4, speed: [0.032, 0.048], color: '#8a7146', cabin: '#e8d5a8' }
  ];

  const vehicles = [];
  sampledRoads.forEach((road, rIdx) => {
    const count = rIdx < 2 ? 7 : 4;
    for (let i = 0; i < count; i++) {
      const spec = vehicleTypes[(rIdx + i) % vehicleTypes.length];
      const dir = i % 2 === 0 ? 1 : -1;
      const spd = spec.speed[0] + Math.random() * (spec.speed[1] - spec.speed[0]);
      vehicles.push({
        roadIdx: rIdx,
        t: Math.random(),
        dir,
        speed: spd,
        laneOffset: dir * (spec.type === 'cycle' ? 4.4 : 2.7),
        spec,
        phase: Math.random() * Math.PI * 2
      });
    }
  });

  let w = 0, h = 0, rafId = null, lastTime = 0, running = false;

  function resize() {
    const rect = mapEl.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = rect.width;
    h = rect.height;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  function samplePoint(road, t) {
    const clamped = Math.max(0, Math.min(1, t));
    const idxFloat = clamped * (road.pts.length - 1);
    const i0 = Math.floor(idxFloat);
    const i1 = Math.min(road.pts.length - 1, i0 + 1);
    const frac = idxFloat - i0;
    const p0 = road.pts[i0];
    const p1 = road.pts[i1];
    const x = (p0.x + (p1.x - p0.x) * frac) * w;
    const y = (p0.y + (p1.y - p0.y) * frac) * h;

    const prev = road.pts[Math.max(0, i0 - 1)];
    const next = road.pts[Math.min(road.pts.length - 1, i1 + 1)];
    const angle = Math.atan2((next.y - prev.y) * h, (next.x - prev.x) * w);
    return { x, y, angle };
  }

  function drawRoads() {
    sampledRoads.forEach((road) => {
      ctx.beginPath();
      road.pts.forEach((pt, idx) => {
        const px = pt.x * w;
        const py = pt.y * h;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      // Asphalt roadbed
      ctx.strokeStyle = 'rgba(20, 23, 28, 0.92)';
      ctx.lineWidth = road.width;
      ctx.lineCap = 'round';
      ctx.stroke();

      // Subtle gold road shoulder
      ctx.strokeStyle = 'rgba(201, 169, 110, 0.22)';
      ctx.lineWidth = road.width + 1.5;
      ctx.stroke();

      // Center dashed lane divider
      ctx.save();
      ctx.setLineDash([6, 8]);
      ctx.strokeStyle = 'rgba(232, 213, 168, 0.22)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.restore();
    });
  }

  function drawVehicle(v, time) {
    const road = sampledRoads[v.roadIdx];
    const { x, y, angle } = samplePoint(road, v.t);
    const moveAngle = v.dir === 1 ? angle : angle + Math.PI;
    const nx = -Math.sin(angle) * v.laneOffset;
    const ny = Math.cos(angle) * v.laneOffset;

    ctx.save();
    ctx.translate(x + nx, y + ny);
    ctx.rotate(moveAngle);

    const { len, wid, type, color, cabin } = v.spec;

    // Headlight cone beam on dark asphalt
    const beamLen = type === 'cycle' ? 16 : type === 'bike' ? 24 : 34;
    const beamGrad = ctx.createLinearGradient(len * 0.5, 0, len * 0.5 + beamLen, 0);
    beamGrad.addColorStop(0, type === 'cycle' ? 'rgba(232, 213, 168, 0.35)' : 'rgba(255, 244, 214, 0.42)');
    beamGrad.addColorStop(1, 'rgba(255, 244, 214, 0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(len * 0.45, -wid * 0.35);
    ctx.lineTo(len * 0.5 + beamLen, -wid * 1.45);
    ctx.lineTo(len * 0.5 + beamLen, wid * 1.45);
    ctx.lineTo(len * 0.45, wid * 0.35);
    ctx.closePath();
    ctx.fill();

    // Soft ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.fillRect(-len * 0.52, -wid * 0.55 + 1.2, len, wid);

    if (type === 'truck') {
      // Cargo container + cab
      ctx.fillStyle = color;
      ctx.fillRect(-len * 0.5, -wid * 0.5, len * 0.68, wid);
      ctx.strokeStyle = 'rgba(232, 213, 168, 0.45)';
      ctx.lineWidth = 0.6;
      ctx.strokeRect(-len * 0.5, -wid * 0.5, len * 0.68, wid);

      ctx.fillStyle = cabin;
      ctx.fillRect(len * 0.2, -wid * 0.46, len * 0.3, wid * 0.92);
    } else if (type === 'car') {
      // Sleek sedan body + dark glass roof
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(-len * 0.5, -wid * 0.5, len, wid, 2);
      ctx.fill();

      ctx.fillStyle = cabin;
      ctx.beginPath();
      ctx.roundRect(-len * 0.22, -wid * 0.36, len * 0.46, wid * 0.72, 1.2);
      ctx.fill();
    } else if (type === 'bike') {
      // Motorbike frame + rider helmet
      ctx.fillStyle = color;
      ctx.fillRect(-len * 0.5, -wid * 0.35, len, wid * 0.7);
      ctx.fillStyle = cabin;
      ctx.beginPath();
      ctx.arc(0, 0, wid * 0.52, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Bicycle with subtle pedal wobble
      const wobble = Math.sin(time * 9 + v.phase) * 0.5;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-len * 0.5, wobble);
      ctx.lineTo(len * 0.5, -wobble);
      ctx.stroke();

      ctx.fillStyle = cabin;
      ctx.beginPath();
      ctx.arc(0, 0, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp headlights (front) & red taillights (rear)
    ctx.fillStyle = '#fff6dc';
    if (type === 'car' || type === 'truck') {
      ctx.fillRect(len * 0.46, -wid * 0.38, 1.4, 1.2);
      ctx.fillRect(len * 0.46, wid * 0.26, 1.4, 1.2);

      ctx.fillStyle = '#ff4d4d';
      ctx.fillRect(-len * 0.52, -wid * 0.38, 1.3, 1.2);
      ctx.fillRect(-len * 0.52, wid * 0.26, 1.3, 1.2);
    } else {
      ctx.beginPath();
      ctx.arc(len * 0.48, 0, 1.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ff4d4d';
      ctx.beginPath();
      ctx.arc(-len * 0.48, 0, 0.95, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function frame(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - lastTime) / 1000 || 0.016);
    lastTime = now;

    ctx.clearRect(0, 0, w, h);
    drawRoads();

    vehicles.forEach((v) => {
      v.t += v.dir * v.speed * dt;
      if (v.t > 1) v.t -= 1;
      if (v.t < 0) v.t += 1;
      drawVehicle(v, now * 0.001);
    });

    rafId = requestAnimationFrame(frame);
  }

  function startScene() {
    if (running) return;
    running = true;
    lastTime = performance.now();
    rafId = requestAnimationFrame(frame);
  }

  function stopScene() {
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
  }

  mapEl.addEventListener('mouseenter', startScene);
  mapEl.addEventListener('mouseleave', () => {
    mapEl.classList.remove('active');
    stopScene();
  });

  // Mobile / touch support: tap map to toggle live diorama
  mapEl.addEventListener('click', (e) => {
    if (e.target.closest('.pin')) return;
    const isActive = mapEl.classList.toggle('active');
    isActive ? startScene() : stopScene();
  });
})();
// MPA END