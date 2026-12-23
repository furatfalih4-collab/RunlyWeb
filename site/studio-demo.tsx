import { useState, useEffect, useRef } from 'react';
import { Pause, Play, Sun, Sunset } from 'lucide-react';
import './studio-demo.css';

const clips = ['runtime', 'prism', 'afterburn'];
const seconds = 12;
const waveform = Array.from({ length: 84 }, (_, i) => {
  const h = Math.round(1 + Math.abs(Math.sin(i * 13.1) * Math.sin(i * 0.23)) * 10);
  return 'M' + (i * 3 + 1) + ' ' + (12 - h) + 'v' + 2 * h;
}).join(' ');
const art = (clip: string) => 'url(/studios/' + clip + '-small.webp)';

// A local, silent storyboard. Only render motion while the visitor plays it.
export function StudioDemo() {
  const container = useRef<HTMLDivElement>(null);
  const [time, setTime] = useState(5.2);
  const [playing, setPlaying] = useState(false);
  const [warmth, setWarmth] = useState(0);
  useEffect(() => {
    if (!playing) return;
    const element = container.current!;
    // Keep the sample idle off screen.
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) setPlaying(false);
    });
    observer.observe(element);
    let id = 0;
    let last = performance.now();
    function step(now: number) {
      if (now - last >= 1000 / 30) {
        const delta = (now - last) / 1000;
        setTime((t) => (t + delta) % seconds);
        last = now;
      }
      id = requestAnimationFrame(step);
    }
    function stop() {
      if (document.hidden) setPlaying(false);
    }
    document.addEventListener('visibilitychange', stop);
    id = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(id);
      observer.disconnect();
      document.removeEventListener('visibilitychange', stop);
    };
  }, [playing]);
  const progress = time / seconds;
  const position = progress * clips.length;
  const index = Math.min(clips.length - 1, Math.floor(position));
  const digits = (value: number) => String(Math.floor(value)).padStart(2, '0');
  return (
    <div className="studio-demo" role="group" aria-label="Try the video and image tools">
      <div ref={container} className="sample-cut">
        <div className="demo-title">
          <button
            type="button"
            aria-label={playing ? 'Pause sequence' : 'Play sequence'}
            onClick={() => setPlaying(!playing)}
          >
            {playing ? (
              <Pause size={13} fill="currentColor" />
            ) : (
              <Play size={13} fill="currentColor" />
            )}
          </button>
          <span>Timeline</span>
          <span className="demo-time" aria-hidden>
            00:{digits(time)}:{digits((time % 1) * 30)}
          </span>
        </div>
        <div className="strip">
          <div className="clips">
            {clips.map((clip) => (
              <span key={clip} style={{ backgroundImage: art(clip) }} />
            ))}
          </div>
          <svg className="wave" aria-hidden viewBox="0 0 252 24" preserveAspectRatio="none">
            <path d={waveform} stroke="currentColor" strokeWidth="2" />
          </svg>
          <span className="playhead" style={{ left: 100 * progress + '%' }} />
          <input
            aria-label="Preview position"
            aria-valuetext={time.toFixed(1) + ' seconds'}
            type="range"
            min={0}
            max={seconds}
            step={0.05}
            value={time}
            onChange={(e) => {
              setPlaying(false);
              setTime(e.target.valueAsNumber);
            }}
          />
        </div>
      </div>
      <div className="sample-grade">
        <div className="scene-crop" aria-hidden>
          {clips.map((clip, i) => (
            <div
              key={clip}
              style={{
                backgroundImage: art(clip),
                opacity: i === index ? 1 : 0,
                transform:
                  'translateX(' + (-8 - 18 * Math.max(0, Math.min(1, position - i))) + '%)',
                filter: 'saturate(1.14)',
              }}
            />
          ))}
          <span
            style={{
              backgroundColor: warmth < 0 ? '#166cff' : '#ffad45',
              opacity: Math.abs(warmth) * 0.005,
            }}
          />
        </div>
        <div className="grade-control">
          <Sun size={15} />
          <input
            aria-label="Color temperature"
            type="range"
            min="-100"
            max="100"
            value={warmth}
            onChange={(e) => setWarmth(e.target.valueAsNumber)}
          />
          <Sunset size={15} />
        </div>
      </div>
    </div>
  );
}
