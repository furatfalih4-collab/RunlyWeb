import { Bot, Blocks, Check, CloudOff, Download, Folder, WandSparkles } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { AppShot } from './shots';
import { ActionLink } from './ui';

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
    image: 'home',
    alt: 'A new chat in Runly, with shortcuts for code, images and video.',
  },
  {
    title: 'Watch it take shape.',
    text: 'The preview sits beside the conversation, so you can talk about what you see. Play a film, look at a picture or run a page.',
    image: 'chat-video',
    alt: 'A conversation about a trailer beside the film itself.',
  },
  {
    title: 'Finish it yourself.',
    text: 'Open the same project in an editor. Change the code, trim the clip or correct the color, and keep every last decision yours.',
    image: 'afterburn-color',
    alt: 'The same film on the Afterburn timeline, with color controls.',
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
              <AppShot name={step.image} alt={step.alt} />
            </li>
          ))}
        </ol>
        <div className="workflow-stage cloud-floor" aria-hidden>
          {steps.map((step, i) => (
            <div key={step.image} data-place={i === active ? 'now' : i < active ? 'past' : 'next'}>
              <AppShot name={step.image} />
            </div>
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
              <Folder size={19} /> Paper Planes
            </strong>
            {['Cover picture', 'Launch trailer', 'Build the game'].map((name, i) => (
              <span key={name}>
                <img
                  src={'/studios/' + ['prism', 'afterburn', 'runtime'][i] + '-small.webp'}
                  alt=""
                />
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
    <section className="finale cloud-floor" aria-labelledby="finale-heading">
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
