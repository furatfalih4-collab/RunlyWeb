import { useEffect, useRef } from 'react';
import { Mark } from '../components';

// The resting daytime mark is a single WebP. Only draw frames during a gust.
export function SkyMark({ day, still, plain }: { day: boolean; still: boolean; plain: boolean }) {
  const surface = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = surface.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const mask = new Image();
    const cloud = new Image();
    let frame = 0,
      disposed = false;
    const motion = matchMedia('(prefers-reduced-motion:reduce)');
    const size = 320,
      start = 80;
    const pieces: { x: number; y: number; scale: number; dx: number; dy: number }[] = [];
    let px = -1,
      py = -1,
      power = 0,
      last = 0;
    let seed = 17;
    const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
    function draw(now: number) {
      if (!ctx || !canvas || disposed) return;
      frame = 0;
      const dt = Math.min(45, now - last || 16);
      last = now;
      const force = power;
      power *= Math.exp(-dt / 150);
      ctx.clearRect(0, 0, 480, 480);
      let settling = false;
      for (const p of pieces) {
        const dx = p.x - px,
          dy = p.y - py;
        const d = Math.hypot(dx, dy) || 1;
        const target = force * Math.max(0, 1 - d / 180) ** 2;
        const ease = 1 - Math.exp(-dt / (target > 1 ? 72 : 172));
        p.dx += ((target * dx) / d - p.dx) * ease;
        p.dy += ((target * dy) / d - p.dy) * ease;
        if (Math.abs(p.dx) + Math.abs(p.dy) > 0.45) settling = true;
        const x = p.x + p.dx,
          y = p.y + p.dy;
        if (day) {
          const w = p.scale * 34 + 26;
          ctx.drawImage(cloud, x - w * 0.5, y - w * 0.32, w, w * 0.62);
        } else {
          const r = p.scale ** 4 * 5 + 1.2;
          ctx.fillStyle = p.scale > 0.55 ? '#fff' : '#c1dbff';
          ctx.beginPath();
          if (r < 4.6) ctx.arc(x, y, r, 0, Math.PI * 2);
          else {
            ctx.moveTo(x - r * 1.5, y);
            ctx.quadraticCurveTo(x, y, x, y - r * 2);
            ctx.quadraticCurveTo(x, y, x + r * 1.5, y);
            ctx.quadraticCurveTo(x, y, x, y + r * 2);
            ctx.quadraticCurveTo(x, y, x - r * 1.5, y);
          }
          ctx.fill();
        }
      }
      const moving = settling || power > 1;
      canvas.classList.toggle('gust', moving);
      if (moving) frame = requestAnimationFrame(draw);
    }
    function gust(event: PointerEvent | MouseEvent) {
      if (!canvas || still || motion.matches || !pieces.length) return;
      const rect = canvas.getBoundingClientRect();
      const click = event.type === 'click';
      px = click ? 240 : (480 * (event.clientX - rect.left)) / rect.width;
      py = click ? 240 : (480 * (event.clientY - rect.top)) / rect.height;
      power = click ? 520 : 228;
      if (!frame) {
        last = performance.now() - 16;
        frame = requestAnimationFrame(draw);
      }
    }
    const host = canvas.parentElement!;
    async function prepare() {
      mask.src = '/landing/runly-cloud.webp';
      if (day) cloud.src = '/landing/cumulus-2.webp';
      await Promise.all([mask.decode(), day ? cloud.decode() : undefined]);
      if (disposed || !ctx || !canvas) return;
      ctx.drawImage(mask, start, start, size, size);
      const pixels = ctx.getImageData(0, 0, 480, 480).data;
      const step = day ? 11 : 8;
      for (let i = start; i < start + size; i += step)
        for (let j = start; j < start + size; j += step) {
          const x = Math.floor(i + step * rand()),
            y = Math.floor(j + step * rand());
          if (pixels[(y * 480 + x) * 4 + 3] > 112)
            pieces.push({ x, y, scale: rand(), dx: 0, dy: 0 });
        }
      ctx.clearRect(0, 0, 480, 480);
      if (!day) draw(performance.now());
      canvas.classList.add('ready');
      host.addEventListener('pointermove', gust);
      host.addEventListener('click', gust);
    }
    void prepare().catch(() => {
      /* Keep the static mark if image decoding is unavailable. */
    });
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      canvas.classList.remove('gust', 'ready');
      host.removeEventListener('pointermove', gust);
      host.removeEventListener('click', gust);
    };
  }, [day, still, plain]);
  if (plain)
    return (
      <div className="ink-sign">
        <Mark />
      </div>
    );
  const contents = (
    <>
      <canvas ref={surface} width="480" height="480" aria-hidden />
      <img src="/landing/runly-cloud.webp" alt="" width="448" height="448" />
    </>
  );
  return still ? (
    <div className="cloud-sign" aria-hidden>
      {contents}
    </div>
  ) : (
    <button
      type="button"
      className="cloud-sign"
      aria-label={day ? 'Blow the clouds' : 'Scatter the stars'}
    >
      {contents}
    </button>
  );
}
