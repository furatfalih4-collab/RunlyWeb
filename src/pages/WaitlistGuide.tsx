import { GuideArt } from './GuideArt';
import { useState } from 'react';
import { ChevronLeft, Plus, ShieldCheck, FolderOpen, MessageCircle, Monitor } from 'lucide-react';

const posts = [
  {
    art: 'Community',
    topic: 'Beta',
    title: 'What happens after you join?',
    body: [
      [
        'Your place in line',
        'Sign up and confirm your email. Once you sign in, Runly assigns your account a number. Sign in with the same account whenever you come back to keep that number.',
      ],
      [
        'Choose what others see',
        'Open Settings to pick an avatar or change your display name. Other members see “Private” by default. Turn off “Keep my name private” to share your name and avatar.',
      ],
      [
        'Opening day',
        'When the beta opens, the button below your position changes to Try Runly. Use it to enter your workspace. Joining the waitlist is free.',
      ],
    ],
  },
  {
    topic: 'Building',
    art: 'Apps',
    title: 'A better first prompt for a booking site',
    body: [
      [
        'Start with one job',
        'Imagine you run a small photo studio. Before choosing fonts or a layout, decide what a visitor needs to do. In this case, they need to request an available session.',
      ],
      [
        'Try this brief',
        '“Build a mobile booking page for a portrait studio. Offer 30- and 60-minute sessions. Let visitors pick a date, enter an email and review the request. Show a clear message if the date is in the past. Leave payments out.”',
      ],
      [
        'Check the edges',
        'Open the mobile preview. Try yesterday’s date, clear the email field and pick the longer session. Ask Runly for one change at a time. Before publishing, verify where a real request goes.',
      ],
    ],
  },
  {
    topic: 'Building',
    art: 'Projects',
    title: 'One project, three conversations',
    body: [
      [
        'Keep the brief in one place',
        'For a studio launch, put the style guide and service list in the project files. Save the tone of voice and audience in the instructions. Every chat in that project can use that context.',
      ],
      [
        'Give each task a thread',
        'Start a chat for the booking page, another for the launch email and a third for FAQs. Each has its own message history. Put decisions the others need in project instructions.',
      ],
      [
        'Come back to the build',
        'Pin the booking chat. Open it again to work on its preview, while keeping marketing drafts in their own conversations.',
      ],
    ],
  },
  {
    topic: 'Beta',
    art: 'Help',
    title: 'How to share a useful bug report',
    body: [
      [
        'Start with the last click',
        'In Help, describe what you tried, what you expected and what appeared instead. Include your browser, device and whether the problem repeats after refreshing.',
      ],
      [
        'Leave secrets out',
        'Never paste passwords, confirmation links or private project files. A short description of the visible error is enough. Signed-in reports go directly to Runly administrators.',
      ],
    ],
  },
];

export function Blog() {
  const [filter, setFilter] = useState('All');
  const [article, read] = useState<(typeof posts)[number]>();
  if (article)
    return (
      <article className="policy-copy guide-story">
        <button onClick={() => read(undefined)}>
          <ChevronLeft />
          All posts
        </button>
        <h2>{article.title}</h2>
        {article.body.map(([heading, text]) => (
          <section key={heading}>
            <h3>{heading}</h3>
            <p>{text}</p>
          </section>
        ))}
      </article>
    );
  return (
    <div className="blog">
      <div className="blog-topics">
        {['All', 'Beta', 'Building'].map((topic) => (
          <button aria-pressed={filter === topic} onClick={() => setFilter(topic)} key={topic}>
            {topic}
          </button>
        ))}
      </div>
      <div className="post-grid">
        {posts
          .filter((p) => filter === 'All' || filter === p.topic)
          .map((p) => (
            <button key={p.title} onClick={() => read(p)}>
              <GuideArt name={p.art} />
              <small>{p.topic}</small>
              <strong>{p.title}</strong>
              <span>{p.body[0][1]}</span>
            </button>
          ))}
      </div>
    </div>
  );
}
const faq = [
  [
    'What can I build?',
    'Describe a website, an app or an automation. In the beta you can work on it in chat and inspect generated files.',
  ],
  [
    'How do I get access?',
    'Join with your email, confirm your account and sign in to see your number. When the beta opens, choose Try Runly below the list.',
  ],
  [
    'Can other people see my email?',
    'The member list never shows email addresses. Your name and avatar stay private unless you share them in Settings.',
  ],
  ['Does joining cost anything?', 'No. Reserving a spot is free and doesn’t start a subscription.'],
];
export function Questions() {
  return (
    <section className="questions">
      {faq.map(([q, a]) => (
        <details key={q}>
          <summary>
            {q}
            <Plus />
          </summary>
          <p>{a}</p>
        </details>
      ))}
    </section>
  );
}
export function Security({ help }: { help: () => void }) {
  return (
    <div className="policy-copy guide-story">
      <ShieldCheck />
      <h2>Your account and your place in line</h2>
      <section>
        <h3>Email verification</h3>
        <p>
          Use the confirmation link in your inbox to finish email signup. Never send anyone that
          link or your password, including Runly support.
        </p>
      </section>
      <section>
        <h3>Private by default</h3>
        <p>
          Other members see your number and join date. You decide whether to show your name and
          avatar. Administrators can identify accounts for support.
        </p>
      </section>
      <section>
        <h3>Using a shared device?</h3>
        <p>Sign out before leaving. Your place stays with your account.</p>
      </section>
      <button className="night-primary" onClick={help}>
        Report a security issue
      </button>
    </div>
  );
}

const steps = [
  {
    title: 'Set the brief',
    icon: FolderOpen,
    description:
      'Keep instructions in a project so each conversation starts with the same details.',
    example: 'Portrait studio',
    text: 'Our clients are families. Offer 30- and 60-minute sessions. Use plain language and avoid stock photos.',
  },
  {
    title: 'Ask for a first draft',
    icon: MessageCircle,
    description:
      'Start a chat for one part of the project. Describe the action a visitor should take.',
    example: 'Booking page',
    text: 'Create a booking page with a date picker. Let visitors compare session lengths before choosing a time.',
  },
  {
    title: 'Check the result',
    icon: Monitor,
    description:
      'Open the preview from the conversation. Test the page at phone size and ask for a specific change.',
    example: 'Mobile review',
    text: 'Try changing the date and session length in this example.',
  },
];
export function Tour() {
  const [step, select] = useState(0);
  const active = steps[step];
  return (
    <div className="tour">
      <div>
        {steps.map((s, i) => (
          <button aria-pressed={i === step} key={s.title} onClick={() => select(i)}>
            <strong>{s.title}</strong>
            {s.description}
          </button>
        ))}
      </div>
      <section>
        <article key={step}>
          <active.icon />
          <small>{active.example}</small>
          <p>{active.text}</p>
          {step === 2 && <StudioExample />}
        </article>
      </section>
    </div>
  );
}

function StudioExample() {
  const [minutes, setMinutes] = useState(30);
  const [day, setDay] = useState('');
  const now = new Date();
  const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
  return (
    <div className="studio-example">
      <label>
        Portrait session
        <input type="date" min={today} value={day} onChange={(e) => setDay(e.target.value)} />
      </label>
      <div>
        {[30, 60].map((n) => (
          <button key={n} aria-pressed={n === minutes} onClick={() => setMinutes(n)}>
            {n} min
          </button>
        ))}
      </div>
      <output>
        {day && day < today
          ? 'Choose today or a later date.'
          : (day
              ? new Date(day + 'T12:00:00').toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                }) + ' · '
              : '') +
            '10:00 – ' +
            (minutes === 30 ? '10:30' : '11:00')}
      </output>
    </div>
  );
}
