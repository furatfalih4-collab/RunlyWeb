import { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  LoaderCircle,
  Download,
  Clapperboard,
  FolderPlus,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import './video-preview.css';

const stamp = (n: number) => Math.floor(n / 60) + ':' + String(Math.floor(n % 60)).padStart(2, '0');
export function VideoActions({ id, download = true }: { id: string; download?: boolean }) {
  return (
    <nav className="video-links" aria-label="Video actions">
      <Link to={'/editor?source=' + id}>
        <Clapperboard />
        Edit video
      </Link>
      <Link to={'/editor?library=' + id + '&view=assets'}>
        <FolderPlus />
        Save to library
      </Link>
      {download && (
        <a href={'/api/media/' + id} download>
          <Download />
          Download video
        </a>
      )}
    </nav>
  );
}

export function VideoPreview({ src }: { src: string }) {
  return <Playback key={src} src={src} />;
}
function Playback({ src }: { src: string }) {
  const video = useRef<HTMLVideoElement>(null),
    frame = useRef<HTMLElement>(null),
    seek = useRef<HTMLInputElement>(null);
  const [playing, setPlaying] = useState(false),
    [ended, finish] = useState(false),
    [duration, length] = useState(0),
    [clock, time] = useState(0),
    [volume, sound] = useState(1),
    [speed, rate] = useState(1),
    [full, expand] = useState(false),
    [idle, hide] = useState(false),
    [loading, buffer] = useState(false),
    [failed, fail] = useState(false);
  const timeout = useRef<number>(0);
  function wake() {
    hide(false);
    clearTimeout(timeout.current);
    timeout.current = window.setTimeout(() => hide(true), 2300);
  }
  useEffect(() => {
    const v = video.current!,
      bar = seek.current!;
    let tick = 0;
    function draw() {
      bar.value = String(v.currentTime);
      bar.style.setProperty('--percent', (100 * v.currentTime) / (v.duration || 1) + '%');
      time(Math.floor(v.currentTime));
    }
    function loop() {
      draw();
      if (!v.paused) tick = requestAnimationFrame(loop);
    }
    function start() {
      cancelAnimationFrame(tick);
      loop();
      wake();
    }
    function fullscreen() {
      expand(document.fullscreenElement === frame.current);
    }
    v.addEventListener('play', start);
    v.addEventListener('timeupdate', draw);
    document.addEventListener('fullscreenchange', fullscreen);
    return () => {
      clearTimeout(timeout.current);
      cancelAnimationFrame(tick);
      v.removeEventListener('play', start);
      v.removeEventListener('timeupdate', draw);
      document.removeEventListener('fullscreenchange', fullscreen);
    };
  }, []);
  function toggle() {
    const v = video.current!;
    if (v.paused)
      void v.play().catch((e) => {
        if (e.name !== 'AbortError') fail(true);
      });
    else v.pause();
  }
  function fullscreen() {
    const v = video.current as HTMLVideoElement & { webkitEnterFullscreen?: () => void };
    if (full) void document.exitFullscreen();
    else if (frame.current?.requestFullscreen)
      void frame.current.requestFullscreen().catch(() => v.webkitEnterFullscreen?.());
    else v.webkitEnterFullscreen?.();
  }
  const label = ended ? 'Replay video' : playing ? 'Pause video' : 'Play video';
  return (
    <section
      ref={frame}
      className="runly-player"
      aria-label="Video preview"
      data-hide={playing && idle && !loading}
      onMouseMove={wake}
      onPointerDown={wake}
      onFocus={wake}
      onKeyDown={(e) => {
        if (e.target instanceof HTMLInputElement) return;
        const v = video.current!;
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault();
          v.currentTime = Math.min(
            duration,
            Math.max(0, v.currentTime + (e.key === 'ArrowLeft' ? -5 : 5)),
          );
        }
        if (e.key === 'm') v.muted = !v.muted;
        if (e.key === 'f') fullscreen();
        if (e.key === 'k') toggle();
        wake();
      }}
    >
      <video
        ref={video}
        playsInline
        preload="metadata"
        src={src}
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          length(v.duration);
          if (v.paused && v.currentTime === 0 && v.duration > 0.3) v.currentTime = 0.1;
        }}
        onPlaying={() => {
          setPlaying(true);
          finish(false);
          buffer(false);
        }}
        onPause={() => {
          setPlaying(false);
          buffer(false);
        }}
        onWaiting={() => buffer(true)}
        onCanPlay={() => buffer(false)}
        onEnded={() => finish(true)}
        onVolumeChange={(e) => sound(e.currentTarget.muted ? 0 : e.currentTarget.volume)}
        onError={() => fail(true)}
      />
      {failed ? (
        <button
          className="player-retry"
          onClick={() => {
            fail(false);
            video.current?.load();
          }}
        >
          <RotateCcw />
          Retry video
        </button>
      ) : (
        <>
          <button type="button" className="player-screen" onClick={toggle} aria-label={label}>
            {(!playing || loading) && (
              <span>
                {loading ? (
                  <LoaderCircle className="player-spin" />
                ) : ended ? (
                  <RotateCcw />
                ) : (
                  <Play fill="currentColor" />
                )}
              </span>
            )}
          </button>
          <div className="player-controls">
            <input
              ref={seek}
              type="range"
              aria-label="Seek video"
              min="0"
              max={duration || 1}
              step="any"
              defaultValue="0"
              disabled={!duration}
              onInput={(e) => {
                video.current!.currentTime = e.currentTarget.valueAsNumber;
                e.currentTarget.style.setProperty(
                  '--percent',
                  (100 * e.currentTarget.valueAsNumber) / duration + '%',
                );
              }}
            />
            <div>
              <button aria-label={playing ? 'Pause' : 'Play'} onClick={toggle}>
                {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
              </button>
              <time>
                {stamp(clock)} <span>/ {stamp(duration)}</span>
              </time>
              <button
                title="Playback speed"
                aria-label={'Playback speed ' + speed + 'x'}
                onClick={() => {
                  const v = video.current!;
                  v.playbackRate = speed >= 2 ? 0.5 : speed + 0.25;
                  rate(v.playbackRate);
                }}
              >
                {speed}×
              </button>
              <button
                aria-label={volume ? 'Mute' : 'Unmute'}
                onClick={() => {
                  const v = video.current!;
                  if (!v.volume) v.volume = 1;
                  v.muted = !!volume;
                }}
              >
                {volume ? <Volume2 /> : <VolumeX />}
              </button>
              <input
                aria-label="Volume"
                type="range"
                min="0"
                max="1"
                step=".01"
                value={volume}
                style={{ '--percent': 100 * volume + '%' } as React.CSSProperties}
                onChange={(e) => {
                  const v = video.current!;
                  v.muted = false;
                  v.volume = e.target.valueAsNumber;
                }}
              />
              <button onClick={fullscreen} aria-label={full ? 'Leave fullscreen' : 'Fullscreen'}>
                {full ? <Minimize /> : <Maximize />}
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
