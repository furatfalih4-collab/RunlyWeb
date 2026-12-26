import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Plan } from './api';
import { useGlide } from './motion';
import { familyOf } from './plan-sizes';
import { credits, price } from './ui';

const million = 1_000_000;
/** One color for what each paid plan adds, smallest first. The last is for bigger sizes on top. */
const colors = ['#0a84ff', '#8e5cf0', '#ff8a3d', '#ff4f8b'];
type Ball = { x: number; y: number; px: number; py: number; tier: number; size: number };

/** A jar where every ball is one million credits. They fall, stack and get out of the way. */
function Jar({ balls: wanted, most, steps }: { balls: number; most: number; steps: number[] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const goal = useRef(wanted);
  const wake = useRef(() => {});
  useEffect(() => {
    goal.current = wanted;
    wake.current();
  }, [wanted]);
  const limits = steps.join();
  useEffect(() => {
    const surface = canvas.current;
    const pen = surface?.getContext('2d');
    if (!surface || !pen) return;
    const tiers = limits.split(',').map(Number);
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const balls: Ball[] = [];
    const pointer = { x: -999, y: -999 };
    let width = 0;
    let height = 0;
    let radius = 10;
    let curve = 0;
    let request = 0;
    let quiet = 0;
    let visible = false;
    let wait = 0;

    // Each ball is drawn once per color and then stamped.
    let stamps: HTMLCanvasElement[] = [];
    function draw() {
      pen!.clearRect(0, 0, width, height);
      for (const ball of balls) {
        const size = radius * 2 * ball.size;
        pen!.drawImage(stamps[ball.tier], ball.x - size / 2, ball.y - size / 2, size, size);
      }
    }
    function resize() {
      const box = surface!.getBoundingClientRect();
      if (!box.width) return;
      const scale = Math.min(devicePixelRatio, 2);
      const grow = width ? box.width / width : 1;
      width = box.width;
      height = box.height;
      surface!.width = width * scale;
      surface!.height = height * scale;
      pen!.setTransform(scale, 0, 0, scale, 0, 0);
      curve = Number.parseFloat(getComputedStyle(surface!).borderBottomLeftRadius) || 0;
      // A full jar holds the largest plan with a little air at the top.
      radius = Math.sqrt((width * height * 0.66) / (Math.max(1, most) * Math.PI));
      stamps = colors.map((color) => {
        const stamp = document.createElement('canvas');
        const side = Math.ceil(radius * 2 * scale);
        stamp.width = stamp.height = side;
        const ink = stamp.getContext('2d')!;
        const middle = side / 2;
        ink.fillStyle = color;
        ink.beginPath();
        ink.arc(middle, middle, middle * 0.97, 0, Math.PI * 2);
        ink.fill();
        const light = ink.createRadialGradient(
          middle * 0.68,
          middle * 0.55,
          0,
          middle,
          middle,
          middle,
        );
        light.addColorStop(0, '#ffffffb8');
        light.addColorStop(0.42, '#ffffff14');
        light.addColorStop(1, '#00000040');
        ink.fillStyle = light;
        ink.fill();
        return stamp;
      });
      for (const ball of balls) {
        ball.x *= grow;
        ball.px = ball.x;
      }
      start();
    }
    function step() {
      const target = goal.current;
      // Pour in, and let the last ones out again.
      if (balls.length < target && --wait <= 0) {
        const index = balls.length;
        const x = width * (0.3 + ((index * 0.618) % 1) * 0.4);
        const found = tiers.findIndex((limit) => index < limit);
        const tier = found < 0 ? colors.length - 1 : Math.min(found, colors.length - 1);
        balls.push({
          x,
          y: -radius,
          px: x + (Math.random() - 0.5) * 3,
          py: -radius * 1.5,
          tier,
          size: 1,
        });
        wait = target - balls.length > 25 ? 1 : 2;
      }
      for (let i = balls.length - 1; i >= target; i--) balls[i].size -= 0.09;
      while (balls.length && balls[balls.length - 1].size <= 0.05) balls.pop();

      let motion = 0;
      for (const ball of balls) {
        const dx = (ball.x - ball.px) * 0.99;
        const dy = (ball.y - ball.py) * 0.99;
        motion = Math.max(motion, Math.abs(dx) + Math.abs(dy));
        ball.px = ball.x;
        ball.py = ball.y;
        ball.x += dx;
        ball.y += dy + radius * 0.016;
        const away = Math.hypot(ball.x - pointer.x, ball.y - pointer.y);
        const reach = radius * 2.6;
        if (away < reach && away > 0) {
          ball.x += ((ball.x - pointer.x) / away) * (reach - away) * 0.16;
          ball.y += ((ball.y - pointer.y) / away) * (reach - away) * 0.16;
        }
      }
      for (let round = 0; round < 5; round++) {
        for (let i = 0; i < balls.length; i++) {
          const one = balls[i];
          for (let j = i + 1; j < balls.length; j++) {
            const two = balls[j];
            const dx = two.x - one.x;
            const dy = two.y - one.y;
            const room = radius * (one.size + two.size);
            const gap = dx * dx + dy * dy;
            if (gap >= room * room || !gap) continue;
            const distance = Math.sqrt(gap);
            const push = ((room - distance) / distance) * 0.5;
            one.x -= dx * push;
            one.y -= dy * push;
            two.x += dx * push;
            two.y += dy * push;
          }
        }
        for (const ball of balls) {
          ball.x = Math.min(width - radius, Math.max(radius, ball.x));
          if (ball.y > height - radius) {
            ball.y = height - radius;
            ball.px += (ball.x - ball.px) * 0.12;
          }
          // The bottom corners are round.
          const cx = ball.x < curve ? curve : ball.x > width - curve ? width - curve : null;
          if (cx === null || ball.y < height - curve) continue;
          const dx = ball.x - cx;
          const dy = ball.y - (height - curve);
          const out = Math.hypot(dx, dy);
          const limit = Math.max(1, curve - radius);
          if (out > limit) {
            ball.x = cx + (dx / out) * limit;
            ball.y = height - curve + (dy / out) * limit;
          }
        }
      }
      return motion;
    }
    function tick() {
      request = 0;
      step();
      const motion = step();
      draw();
      quiet = motion < radius * 0.03 && balls.length === goal.current ? quiet + 1 : 0;
      if (visible && quiet < 40) request = requestAnimationFrame(tick);
    }
    function start() {
      quiet = 0;
      if (!width) return;
      if (still) {
        for (let i = 0; i < 700; i++) step();
        draw();
      } else if (visible && !request) request = requestAnimationFrame(tick);
    }
    wake.current = start;
    const sizes = new ResizeObserver(resize);
    sizes.observe(surface);
    const sight = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) start();
    });
    sight.observe(surface);
    function follow(event: PointerEvent) {
      const box = surface!.getBoundingClientRect();
      pointer.x = event.clientX - box.left;
      pointer.y = event.clientY - box.top;
      start();
    }
    function leave() {
      pointer.x = pointer.y = -999;
    }
    function toss() {
      for (const ball of balls) {
        ball.px += (Math.random() - 0.5) * radius * 0.9;
        ball.py += radius * (0.35 + Math.random() * 0.5);
      }
      start();
    }
    if (!still) {
      surface.addEventListener('pointermove', follow);
      surface.addEventListener('pointerleave', leave);
      surface.addEventListener('pointerdown', toss);
    }
    return () => {
      cancelAnimationFrame(request);
      sizes.disconnect();
      sight.disconnect();
      surface.removeEventListener('pointermove', follow);
      surface.removeEventListener('pointerleave', leave);
      surface.removeEventListener('pointerdown', toss);
    };
  }, [most, limits]);
  return <canvas ref={canvas} className="jar" aria-hidden />;
}

/** Digits that roll to their new value. */
function Rolling({ children }: { children: string }) {
  return (
    <span className="rolling" key={children}>
      {children}
    </span>
  );
}

/** Pour credits, see the plan. Every number comes from the plans themselves. */
export function CreditJar({
  catalog,
  action,
}: {
  catalog: Plan[];
  action: (plan: Plan) => ReactNode;
}) {
  // The cheapest plan that covers an amount, and the one with more credits when prices tie.
  const plans = [...catalog].sort(
    (a, b) =>
      a.monthly_price_cents - b.monthly_price_cents || b.monthly_credits - a.monthly_credits,
  );
  const families = plans.filter((plan) => familyOf(plan.id) === plan.id);
  const paid = families.filter((plan) => plan.monthly_credits > 0);
  const most = Math.max(1, ...plans.map((plan) => Math.round(plan.monthly_credits / million)));
  const [wanted, setWanted] = useState(40);
  const amount = Math.min(wanted, most);
  const fit =
    plans.find((plan) => plan.monthly_credits >= amount * million) ?? plans[plans.length - 1];
  const spare = Math.round(fit.monthly_credits / million) - amount;
  const chips = useRef<HTMLDivElement>(null);
  useGlide(chips, familyOf(fit.id));
  return (
    <section className="credit-jar" aria-labelledby="jar-heading" data-reveal>
      <div className="jar-glass">
        <Jar
          balls={amount}
          most={most}
          steps={paid.map((plan) => Math.round(plan.monthly_credits / million))}
        />
        <p>
          <b>1 ball</b> is 1 million credits
        </p>
      </div>
      <div className="jar-side">
        <h2 id="jar-heading">Pour your month.</h2>
        <label htmlFor="usage">How many credits do you want each month?</label>
        <output htmlFor="usage">
          <Rolling>{amount ? amount + ' million' : 'None'}</Rolling>
        </output>
        <input
          id="usage"
          type="range"
          min={0}
          max={most}
          value={amount}
          aria-valuetext={amount + ' million credits'}
          style={{ '--fill': (amount / most) * 100 + '%' } as CSSProperties}
          onChange={(event) => setWanted(event.target.valueAsNumber)}
        />
        <div className="segments jar-plans" role="group" aria-label="Fill to a plan" ref={chips}>
          <span className="glide" aria-hidden />
          {families.map((plan) => (
            <button
              type="button"
              key={plan.id}
              aria-pressed={plan.id === familyOf(fit.id)}
              onClick={() => setWanted(Math.round(plan.monthly_credits / million))}
            >
              {plan.monthly_credits > 0 && (
                <i style={{ background: colors[Math.min(paid.indexOf(plan), 2)] }} aria-hidden />
              )}
              {plan.name}
            </button>
          ))}
        </div>
        <div className="jar-fit" aria-live="polite">
          <strong>
            <Rolling>{fit.name}</Rolling>
          </strong>
          <span>
            <Rolling>{price(fit)}</Rolling> a month
          </span>
          <p>
            {fit.monthly_credits
              ? credits(fit.monthly_credits) +
                ' credits' +
                (spare > 0 ? `, with ${spare} million to spare.` : '. A perfect fit.')
              : 'All three editors, with no monthly bill.'}
          </p>
        </div>
        {action(fit)}
      </div>
    </section>
  );
}
