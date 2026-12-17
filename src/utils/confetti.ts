/**
 * Lightweight, zero-dependency executive confetti burst in CDI brand colors.
 * GPU-smooth HTML5 Canvas, ~1.7s duration, pointer-events: none, respects prefers-reduced-motion.
 */
const CDI_PALETTE = [
  '#2563EB', // Royal Blue
  '#4F46E5', // Indigo
  '#7C3AED', // Violet
  '#10B981', // Emerald
  '#F59E0B', // Warm Gold
  '#38BDF8', // Sky
];

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  aspect: number;
  color: string;
  rotation: number;
  vr: number;
  wobble: number;
  vw: number;
  shape: 'rect' | 'circle';
}

export function launchCdiConfetti(intensity: 'normal' | 'celebrate' = 'normal') {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return;
  }

  const canvas = document.createElement('canvas');
  canvas.style.position = 'fixed';
  canvas.style.inset = '0';
  canvas.style.width = '100vw';
  canvas.style.height = '100vh';
  canvas.style.pointerEvents = 'none';
  canvas.style.zIndex = '9999';

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = window.innerWidth;
  const height = window.innerHeight;
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);

  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(dpr, dpr);
  document.body.appendChild(canvas);

  const count = intensity === 'celebrate' ? 85 : 60;
  const originX = width * 0.5;
  const originY = height * 0.42;

  const particles: Particle[] = Array.from({ length: count }, () => {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.15;
    const speed = (intensity === 'celebrate' ? 7.5 : 6.2) + Math.random() * 6.5;
    return {
      x: originX + (Math.random() - 0.5) * 80,
      y: originY + (Math.random() - 0.5) * 30,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 2.2,
      size: 6 + Math.random() * 4.5,
      aspect: 0.45 + Math.random() * 0.45,
      color: CDI_PALETTE[Math.floor(Math.random() * CDI_PALETTE.length)],
      rotation: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.22,
      wobble: Math.random() * Math.PI * 2,
      vw: 0.08 + Math.random() * 0.1,
      shape: Math.random() > 0.25 ? 'rect' : 'circle',
    };
  });

  const durationMs = intensity === 'celebrate' ? 1900 : 1650;
  const startTime = performance.now();

  const render = (now: number) => {
    const elapsed = now - startTime;
    if (elapsed >= durationMs) {
      canvas.remove();
      return;
    }

    ctx.clearRect(0, 0, width, height);

    // Smooth fade-out in final 35% of animation
    const fadeStart = durationMs * 0.65;
    const globalAlpha = elapsed > fadeStart ? Math.max(0, 1 - (elapsed - fadeStart) / (durationMs - fadeStart)) : 1;

    for (const p of particles) {
      p.vx *= 0.985;
      p.vy = p.vy * 0.985 + 0.22; // gentle gravity
      p.wobble += p.vw;
      p.x += p.vx + Math.sin(p.wobble) * 0.65;
      p.y += p.vy;
      p.rotation += p.vr;

      ctx.save();
      ctx.globalAlpha = globalAlpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.fillStyle = p.color;

      if (p.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.42, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const tilt = Math.cos(p.wobble);
        ctx.fillRect(-p.size / 2, (-p.size * p.aspect * tilt) / 2, p.size, p.size * p.aspect * tilt);
      }
      ctx.restore();
    }

    requestAnimationFrame(render);
  };

  requestAnimationFrame(render);
}
