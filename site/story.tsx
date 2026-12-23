import { Bot, Blocks, Check, CloudOff, Download, Folder, WandSparkles } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ActionLink } from './ui';

/** The Runly mark in cloud, stacked in layers so it has real thickness as it turns. */
export function CloudMark({ className = '' }: { className?: string }) {
  return (
    <div className={'cloud-mark ' + className} aria-hidden>
      <div>
        {Array.from({ length: 9 }, (_, i) => (
          <span key={i} style={{ '--z': i - 4 } as CSSProperties} />
        ))}
      </div>
    </div>
  );
}

const statement =
  'Runly is a desktop studio for making things with AI. Say what you want and watch it take shape beside the chat. Then open a real editor and finish it yourself. Your code, video and images stay together in one project, on your own computer.';

export function Statement() {
  const words = statement.split(' ');
  return (
    <section className="statement page-shell" aria-label="About Runly">
      <p>
        {words.map((word, i) => {
          const start = 14 + (i / words.length) * 40;
          return (
            <span
              key={i}
              style={{
                animationRange: `cover ${start.toFixed(1)}% cover ${(start + 8).toFixed(1)}%`,
              }}
            >
              {word}{' '}
            </span>
          );
        })}
      </p>
    </section>
  );
}

const steps = [
  {
    title: 'Describe it.',
    text: 'Start with a prompt, a reference or a project you already have. Pick the model and how much effort it should spend.',
    image: 'composer.jpg',
    alt: 'A new conversation in the Runly composer.',
  },
  {
    title: 'Watch it take shape.',
    text: 'The live preview sits beside the conversation and changes as the work does. Switch to a phone size to check the small screen.',
    image: 'runtime-chat-window.webp',
    alt: 'A conversation beside the live Fieldwork portfolio.',
  },
  {
    title: 'Finish it yourself.',
    text: 'Open the same project in an editor. Change the code, trim the clip or correct the color, and keep every last decision yours.',
    image: 'afterburn-window.webp',
    alt: 'The Fieldwork film on the Afterburn timeline.',
  },
];

export function Workflow() {
  const [active, setActive] = useState(0);
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          if (entry.isIntersecting)
            setActive([...list.current!.children].indexOf(entry.target as Element));
      },
      { rootMargin: '-48% 0px -48% 0px' },
    );
    for (const step of list.current!.children) observer.observe(step);
    return () => observer.disconnect();
  }, []);
  return (
    <section className="workflow page-shell" aria-labelledby="workflow-heading">
      <h2 id="workflow-heading" data-reveal>
        From a sentence <em>to something finished.</em>
      </h2>
      <div className="workflow-body">
        <ol ref={list}>
          {steps.map((step, i) => (
            <li key={step.title} data-active={i === active}>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
              <img
                src={'/studios/' + step.image}
                width="1600"
                height="1000"
                alt={step.alt}
                loading="lazy"
                decoding="async"
              />
            </li>
          ))}
        </ol>
        <div className="workflow-stage" aria-hidden>
          {steps.map((step, i) => (
            <img
              key={step.image}
              src={'/studios/' + step.image}
              alt=""
              loading="lazy"
              decoding="async"
              data-place={i === active ? 'now' : i < active ? 'past' : 'next'}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

export function Toolkit() {
  return (
    <section className="toolkit page-shell" aria-labelledby="toolkit-heading">
      <h2 id="toolkit-heading" data-reveal>
        Built around <em>the way you work.</em>
      </h2>
      <div className="bento">
        <article className="tile tile-projects" data-reveal data-tilt>
          <div className="tile-copy">
            <h3>Projects hold everything</h3>
            <p>Keep related chats and files together, and pick up where you left off.</p>
          </div>
          <div className="project-tree" aria-hidden>
            <strong>
              <Folder size={19} /> Fieldwork
            </strong>
            {['Cover artwork', 'Cut the trailer', 'Landscape portfolio'].map((name, i) => (
              <span key={name}>
                <img src={'/studios/' + ['prism', 'afterburn', 'runtime'][i] + '.webp'} alt="" />
                {name}
              </span>
            ))}
          </div>
        </article>
        <article className="tile tile-local" data-reveal data-tilt>
          <CloudOff size={34} aria-hidden />
          <div className="tile-copy">
            <h3>Works offline</h3>
            <p>
              Open a local project and edit without a connection. Only online features need an
              account.
            </p>
          </div>
        </article>
        <article className="tile tile-approve" data-reveal data-tilt>
          <div className="command" aria-hidden>
            <code>npm run dev</code>
            <span>
              <Check size={15} /> Approved
            </span>
          </div>
          <div className="tile-copy">
            <h3>You approve what runs</h3>
            <p>Review the start command and its dependencies before a local app opens.</p>
          </div>
        </article>
        <article className="tile tile-orbit" data-reveal data-tilt>
          <div className="orbit" aria-hidden>
            <i />
            <i />
            <Bot size={30} />
          </div>
          <div className="tile-copy">
            <h3>Agents</h3>
            <p>Hand the job to a specialist.</p>
          </div>
        </article>
        <article className="tile tile-stack" data-reveal data-tilt>
          <div className="sheets" aria-hidden>
            <i />
            <i />
            <i>
              <WandSparkles size={26} />
            </i>
          </div>
          <div className="tile-copy">
            <h3>Skills</h3>
            <p>Write instructions once. Reuse them in every project.</p>
          </div>
        </article>
        <article className="tile tile-blocks" data-reveal data-tilt>
          <div className="cubes" aria-hidden>
            <i />
            <i />
            <i />
            <Blocks size={26} />
          </div>
          <div className="tile-copy">
            <h3>Integrations</h3>
            <p>Connect the tools you already use.</p>
          </div>
        </article>
      </div>
    </section>
  );
}

export function Finale() {
  return (
    <section className="finale" aria-labelledby="finale-heading">
      <CloudMark />
      <h2 id="finale-heading" data-reveal>
        Let your ideas run.
      </h2>
      <p data-reveal>The app and every editor are free to start.</p>
      <div data-reveal>
        <ActionLink to="/download">
          <Download size={18} aria-hidden /> Get the app
        </ActionLink>
      </div>
    </section>
  );
}
