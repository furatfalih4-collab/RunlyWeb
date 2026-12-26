import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowRight, Pause, Play, Plus, RotateCcw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ModelPreview } from './showcase';
import { AppShot, Detail, Shot } from './shots';
import { Words } from './ui';

const highlights = [
  {
    art: 'runtime',
    title: 'Say what you want.',
    text: 'Runly explains each change in plain words.',
    shot: 'chat-code',
    alt: 'A chat about a paper plane game, with a short piece of code in the answer.',
  },
  {
    art: 'afterburn',
    title: 'Cut the film.',
    text: 'Clips, titles and music on one timeline.',
    shot: 'afterburn-color',
    alt: 'Four roller coaster clips on the Afterburn timeline, with color controls beside them.',
  },
  {
    art: 'prism',
    title: 'Finish the cover.',
    text: 'Layers, blend modes and color in Prism.',
    shot: 'prism-adjust',
    alt: 'The Paper Planes cover open in Prism, with adjustments and eight layers.',
  },
  {
    art: 'runtime',
    title: 'Open the code.',
    text: 'Every file is yours to edit in Runtime.',
    shot: 'runtime',
    alt: 'The game’s JavaScript open in Runtime.',
  },
  {
    art: 'prism',
    title: 'Set the mood.',
    text: 'Light or dark, under a sky that moves.',
    shot: 'settings',
    alt: 'Appearance settings with the light and dark themes and a living sky.',
  },
];
const pace = 5200;

/** A gallery that moves on by itself until someone takes over. */
function Highlights() {
  const track = useRef<HTMLDivElement>(null);
  const started = useRef(false);
  const heading = useRef<number | null>(null);
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(false);
  const last = highlights.length - 1;
  const go = useCallback((index: number) => {
    const list = track.current;
    const card = list?.children[index] as HTMLElement | undefined;
    if (!list || !card) return;
    heading.current = index;
    setActive(index);
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    list.scrollTo({
      left: card.offsetLeft - (list.clientWidth - card.offsetWidth) / 2,
      behavior: still ? 'instant' : 'smooth',
    });
  }, []);
  useEffect(() => {
    const list = track.current!;
    const cards = [...list.children];
    const centered = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const index = cards.indexOf(entry.target);
          // Ignore the cards a longer jump passes on its way.
          if (heading.current !== null && heading.current !== index) continue;
          heading.current = null;
          setActive(index);
        }
      },
      { root: list, threshold: 0.7 },
    );
    for (const card of cards) centered.observe(card);
    // Start once when the gallery is first seen, and rest whenever it leaves.
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) started.current = true;
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) setPlaying(false);
        else if (!started.current) {
          started.current = true;
          setPlaying(true);
        }
      },
      { threshold: 0.5 },
    );
    seen.observe(list);
    return () => {
      centered.disconnect();
      seen.disconnect();
    };
  }, []);
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => (active < last ? go(active + 1) : setPlaying(false)), pace);
    return () => clearTimeout(timer);
  }, [playing, active, last, go]);
  // Once someone takes the controls, the gallery never starts by itself.
  const takeOver = () => {
    started.current = true;
    heading.current = null;
    setPlaying(false);
  };
  const ended = active === last && !playing;
  return (
    <section className="highlights" aria-labelledby="highlights-heading">
      <h2 id="highlights-heading" className="page-shell" data-reveal>
        Get the highlights.
      </h2>
      <div
        className="highlight-track"
        ref={track}
        role="group"
        tabIndex={0}
        aria-label="Highlights"
        onPointerDown={takeOver}
        onWheel={(event) => Math.abs(event.deltaX) > Math.abs(event.deltaY) && takeOver()}
        onKeyDown={takeOver}
      >
        {highlights.map(({ art, title, text, shot, alt }, index) => (
          <article key={title} className="highlight" data-active={index === active}>
            <Shot name={art} className="highlight-art" sizes="90vw" />
            <h3>
              {title} <span>{text}</span>
            </h3>
            <div className="highlight-window">
              <AppShot name={shot} alt={alt} sizes="(max-width: 920px) 94vw, 980px" />
            </div>
          </article>
        ))}
      </div>
      <div className="highlight-controls">
        <div className="dots">
          {highlights.map(({ title }, index) => (
            <button
              type="button"
              key={title}
              aria-label={title}
              aria-current={index === active}
              onClick={() => {
                takeOver();
                go(index);
              }}
            >
              <i data-running={index === active && playing} />
            </button>
          ))}
        </div>
        <button
          type="button"
          className="round-button"
          aria-label={
            playing ? 'Pause highlights' : ended ? 'Replay highlights' : 'Play highlights'
          }
          onClick={() => {
            started.current = true;
            if (ended) go(0);
            setPlaying(!playing);
          }}
        >
          {playing ? (
            <Pause size={20} fill="currentColor" strokeWidth={0} />
          ) : ended ? (
            <RotateCcw size={20} />
          ) : (
            <Play size={20} fill="currentColor" strokeWidth={0} />
          )}
        </button>
      </div>
    </section>
  );
}

// Areas are in the coordinates of a 1580 by 988 capture.
const parts = [
  {
    name: 'Conversation',
    text: 'Say what you want in plain words. Each answer explains what changed.',
    at: [296, 56, 670, 262],
  },
  {
    name: 'Composer',
    text: 'Type, talk or attach a file. Choose the model for each message.',
    at: [292, 866, 672, 108],
  },
  {
    name: 'Preview',
    text: 'The work itself, beside the chat. Here it is a film you can play.',
    at: [1014, 54, 556, 920],
  },
  {
    name: 'Playback',
    text: 'Play the cut or drag to any moment without leaving the conversation.',
    at: [1018, 914, 550, 56],
  },
  {
    name: 'Projects',
    text: 'Chats and files for one idea stay together in one folder.',
    at: [8, 274, 246, 240],
  },
  {
    name: 'Editor',
    text: 'One button opens the same project in Runtime, Afterburn or Prism.',
    at: [1434, 2, 100, 38],
  },
];

/** The whole window stays in view; choosing a part lights it and dims the rest. */
function CloserLook() {
  const [active, setActive] = useState(0);
  const [x, y, width, height] = parts[active].at;
  const light = {
    '--top': (y / 988) * 100 + '%',
    '--right': (1 - (x + width) / 1580) * 100 + '%',
    '--bottom': (1 - (y + height) / 988) * 100 + '%',
    '--left': (x / 1580) * 100 + '%',
  } as CSSProperties;
  const sizes = '(max-width: 920px) 94vw, 900px';
  return (
    <section className="closer-look" aria-labelledby="closer-heading">
      <div className="page-shell">
        <h2 id="closer-heading" data-reveal>
          Take a closer look.
        </h2>
        <div className="look-stage" data-reveal>
          <ul>
            {parts.map(({ name, text }, index) => (
              <li key={name} data-active={index === active}>
                <button
                  type="button"
                  aria-expanded={index === active}
                  aria-controls={'part-' + index}
                  onClick={() => setActive(index)}
                >
                  {name}
                  <Plus size={18} aria-hidden />
                </button>
                <div id={'part-' + index} inert={index !== active}>
                  <p>{text}</p>
                </div>
              </li>
            ))}
          </ul>
          {/* A dimmed picture with a bright copy on top; only the opening in the copy moves. */}
          <div className="look-window" style={light}>
            <AppShot
              name="chat-video"
              sizes={sizes}
              alt={'The Runly window with ' + parts[active].name.toLowerCase() + ' highlighted.'}
            />
            <span className="look-ring" aria-hidden />
            <AppShot name="chat-video" sizes={sizes} className="look-lit" />
          </div>
        </div>
      </div>
    </section>
  );
}

const works = [
  {
    id: 'runtime',
    editor: 'Runtime',
    title: 'The game',
    text: 'Paper Planes in plain JavaScript. Every file is there to open, change and keep.',
    at: [368, 78, 440, 420] as [number, number, number, number],
    alt: 'The game’s code in Runtime.',
  },
  {
    id: 'afterburn',
    editor: 'Afterburn',
    title: 'The film',
    text: 'Night Ride, a roller coaster trailer. Four clips and a song on one timeline.',
    at: [500, 96, 560, 536] as [number, number, number, number],
    alt: 'A neon tunnel in the Afterburn viewer.',
  },
  {
    id: 'prism',
    editor: 'Prism',
    title: 'The cover',
    text: 'Eight layers, twelve blend modes and one very large paper plane.',
    at: [690, 112, 580, 556] as [number, number, number, number],
    alt: 'The cover’s plane and sun in Prism.',
  },
];

export function Product() {
  return (
    <div className="product-page">
      <header className="panorama page-shell">
        <h1>
          <Words text="One project," quiet="one workspace." />
        </h1>
        <p>Ask for it, watch it appear, then finish it yourself. All in the same window.</p>
        <div className="hero-actions">
          <Link to="/download" className="btn btn-primary">
            Get Runly
          </Link>
          <Link to="/pricing" className="btn btn-secondary">
            See plans
          </Link>
        </div>
      </header>
      <div className="product-window page-shell" data-reveal>
        <AppShot
          name="home"
          eager
          sizes="(max-width: 920px) 94vw, 1180px"
          alt="A new chat in Runly, ready to start with code, an image or a video."
        />
      </div>
      <Highlights />
      <CloserLook />
      <section className="works page-shell" aria-labelledby="works-heading">
        <h2 id="works-heading" data-reveal>
          Three editors. <em>Three finished pieces.</em>
        </h2>
        <p className="section-lead" data-reveal>
          Open the sample projects up close.
        </p>
        <div className="works-grid">
          {works.map(({ id, editor, title, text, at, alt }) => (
            <article key={id} className={'work work-' + id} data-reveal data-tilt>
              <span className="app-name">
                <img
                  className={'app-icon icon-' + id}
                  src={'/studios/' + id + '.svg'}
                  width="36"
                  height="36"
                  alt=""
                />
                {editor}
              </span>
              <h3>{title}</h3>
              <p>{text}</p>
              <Detail name={id} at={at} alt={alt} />
            </article>
          ))}
        </div>
      </section>
      <section className="model-block page-shell" aria-labelledby="pick-heading" data-reveal>
        <div>
          <h2 id="pick-heading">Pick the mind for the job.</h2>
          <p>
            Compare Claude and ChatGPT models by cost and context, then set how much effort each
            task deserves.
          </p>
        </div>
        <ModelPreview />
      </section>
      <section className="page-end" data-reveal>
        <h2>Start your own project.</h2>
        <div>
          <Link to="/download" className="btn btn-primary">
            Get Runly <ArrowRight size={16} />
          </Link>
          <Link to="/software" className="btn btn-secondary">
            Explore the software
          </Link>
        </div>
      </section>
    </div>
  );
}
