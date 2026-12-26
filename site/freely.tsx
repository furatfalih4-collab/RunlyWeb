import { useRef, useState, type CSSProperties } from 'react';
import { CodeXml, MessageCircle, Puzzle } from 'lucide-react';
import { safeExternalUrl } from './api';
import { useGlide } from './motion';
import './freely.css';

const models = [
  {
    name: 'Freely Chat',
    tab: 'Chat',
    icon: MessageCircle,
    text: 'Draft a message, summarize notes or explore an idea.',
  },
  {
    name: 'Freely Code',
    tab: 'Code',
    icon: CodeXml,
    text: 'Explain a snippet, find a bug or write a test.',
  },
];

function extensionUrl() {
  const url = import.meta.env.VITE_FREELY_EXTENSION_URL;
  if (!url) return null;
  try {
    return safeExternalUrl(url);
  } catch {
    return null;
  }
}

/** Two faces and a stack of thin discs between them, which makes a real edge in 3D. */
function Chip({ faces = false }: { faces?: boolean }) {
  return (
    <>
      {Array.from({ length: faces ? 17 : 7 }, (_, i) => (
        <i key={i} style={{ '--layer': i } as CSSProperties} />
      ))}
      {models.map(({ name, icon: Icon }) => (
        <b key={name}>
          <span>
            {faces ? (
              <Icon strokeWidth={1.7} />
            ) : (
              <svg viewBox="0 0 64 64" fill="none">
                <path d="M15 15H40C50 15 53.5 26 45 32M15 43L26 33L44 51" />
              </svg>
            )}
          </span>
        </b>
      ))}
    </>
  );
}

export function Freely() {
  const url = extensionUrl();
  // Each flip adds half a turn, so the chip never spins backwards.
  const [flips, setFlips] = useState(0);
  const side = flips % 2;
  const choice = useRef<HTMLDivElement>(null);
  useGlide(choice, side);
  const flip = () => setFlips(flips + 1);
  const model = models[side];
  return (
    <section
      className="freely-section cloud-floor page-shell"
      data-reveal
      id="freely"
      aria-labelledby="freely-heading"
    >
      <div className="freely-copy">
        <h2 id="freely-heading">
          Free AI with <em>Freely.</em>
        </h2>
        <p>Earn Chips with the browser extension. Spend them on basic models.</p>
        {url ? (
          <a className="extension-action" href={url} rel="noopener noreferrer">
            <Puzzle size={19} aria-hidden /> Download browser extension
          </a>
        ) : (
          <p className="extension-action">
            <Puzzle size={19} aria-hidden /> Browser extension <span>Coming soon</span>
          </p>
        )}
      </div>
      <div className="freely-toss">
        <div className="loose-chips" aria-hidden>
          {[0, 1, 2, 3].map((i) => (
            <span className="chip" key={i}>
              <Chip />
            </span>
          ))}
        </div>
        <button
          type="button"
          className="toss"
          aria-label={'Flip the Chip to ' + models[1 - side].name}
          onClick={flip}
        >
          {/* Two names for one jump, because an animation only restarts when its name changes. */}
          <span className="toss-jump" data-jump={flips ? ['even', 'odd'][side] : undefined}>
            <span className="chip" style={{ '--half-turns': flips * 5 } as CSSProperties}>
              <Chip faces />
            </span>
          </span>
          <span className="toss-shadow" aria-hidden />
        </button>
        <div className="freely-model">
          <div className="segments" role="group" aria-label="Basic model" ref={choice}>
            <span className="glide" aria-hidden />
            {models.map(({ tab, name }, index) => (
              <button
                type="button"
                key={tab}
                aria-label={name}
                aria-pressed={index === side}
                onClick={() => index !== side && flip()}
              >
                {tab}
              </button>
            ))}
          </div>
          <p aria-live="polite">
            <strong>{model.name}</strong> {model.text}
          </p>
          <small>Models may change before launch.</small>
        </div>
      </div>
    </section>
  );
}
