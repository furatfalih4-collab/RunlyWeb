import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CircleHelp,
  Clapperboard,
  KeyRound,
  Laptop2,
  LifeBuoy,
  Mail,
  Monitor,
  Plus,
  Search,
  Sparkles,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { docGroups, searchDocs } from './docs-content';
import { DocResults } from './docs';
import { operator } from './legal';
import { SocialCards } from './socials';
import { Words } from './ui';
import { WaitlistFrame } from './waitlist-frame';

export const planQuestions = [
  [
    'How do credits work?',
    'Every message to an AI model uses credits. Longer work and larger models use more. Credits work with all models. Chips work with basic models.',
  ],
  [
    'How do I change or cancel my plan?',
    'Go to Plans & billing in your account. Choose a new plan or open the billing portal to cancel.',
  ],
  [
    'What does x2 mean?',
    'It’s a bigger size of the same plan. Pro x2 has everything in Pro with twice the monthly credits, for twice the price.',
  ],
  [
    'Do unused credits carry over?',
    'No. Your plan’s credits start fresh each month, and what’s left from the month before expires. Chips don’t expire this way.',
  ],
  ['Do I need an account for local editing?', 'No. You only need an account for online features.'],
];
export function Question({ question, answer }: { question: string; answer: string }) {
  return (
    <details className="question">
      <summary>
        {question}
        <Plus size={19} aria-hidden />
      </summary>
      <p>{answer}</p>
    </details>
  );
}
type Topic = {
  icon: LucideIcon;
  title: string;
  link: string;
  action: string;
  questions: string[][];
};
const topics: Topic[] = [
  {
    icon: Monitor,
    title: 'Desktop & installation',
    link: '/download',
    action: 'See releases',
    questions: [
      [
        'Where do I get the installer?',
        'On Download, choose the installer for your operating system and processor. Check the file against the listed SHA-256 checksum.',
      ],
      [
        'Does Runly work offline?',
        'Editing does. You need a connection and a linked account for AI.',
      ],
      ['How do I open an editor?', 'Open a project chat and choose Editor in the top bar.'],
      [
        'How do I preview a project?',
        'Choose Preview. For local apps, review the start command and dependencies before you approve them. Only run projects you trust.',
      ],
    ],
  },
  {
    icon: KeyRound,
    title: 'Account & sign-in',
    link: '/account/settings',
    action: 'Account settings',
    questions: [
      [
        'How do I change my password?',
        'In Settings, open Change password. Enter your current password, then enter your new password twice. Sign in again after the change.',
      ],
      [
        'How do I update my display name?',
        'Go to Settings, edit your display name under Personal information and choose Save changes.',
      ],
    ],
  },
  {
    icon: Wallet,
    title: 'Plans & credits',
    link: '/account/billing',
    action: 'Manage billing',
    questions: planQuestions,
  },
  {
    icon: Laptop2,
    title: 'Linked devices',
    link: '/account/devices',
    action: 'Manage devices',
    questions: [
      [
        'How do I link a computer?',
        'In Devices, choose Generate code. Open Link account in the desktop app and enter the code before it expires. Keep the code private.',
      ],
      [
        'How do I disconnect a device?',
        'Open Devices and find the computer you want to disconnect. Choose Revoke and confirm. You can generate a new code to link it again.',
      ],
    ],
  },
  {
    icon: LifeBuoy,
    title: 'Something’s wrong',
    link: '/docs/troubleshooting',
    action: 'Troubleshooting guide',
    questions: [
      [
        'Why doesn’t AI answer?',
        'Check your connection, that the app is linked to your account and that you have credits left in Usage. If all three are fine, try another model.',
      ],
      [
        'I was charged by mistake. What now?',
        'Contact us with the date of the charge and the receipt number. We refund wrong charges in full. Never send your card number.',
      ],
      [
        'Someone else is using my account.',
        'Change your password, then revoke any computer you don’t recognize in Devices. After that, tell us.',
      ],
    ],
  },
];
const groupIcons: LucideIcon[] = [BookOpen, Sparkles, Clapperboard, Wallet, LifeBuoy];

function Contact() {
  return (
    <section className="contact" id="contact" aria-labelledby="contact-heading">
      <h2 id="contact-heading">Talk to us</h2>
      <p>
        Tell us what you did, what happened and which system you use. Never share passwords, codes
        or card numbers.
      </p>
      {operator.email && (
        <a className="btn btn-primary" href={'mailto:' + operator.email}>
          <Mail size={18} aria-hidden /> {operator.email}
        </a>
      )}
      <SocialCards />
    </section>
  );
}

export function Support() {
  const [query, setQuery] = useState('');
  const term = query.toLowerCase().trim();
  const results = topics
    .map((topic) => ({
      ...topic,
      questions: topic.questions.filter((pair) =>
        [topic.title, ...pair].join(' ').toLowerCase().includes(term),
      ),
    }))
    .filter((topic) => topic.questions.length);
  const guides = searchDocs(term).length;
  const count = results.reduce((sum, topic) => sum + topic.questions.length, 0);
  return (
    <section className="help-page">
      <header className="panorama">
        <div className="page-shell">
          <h1>
            <Words text="How can we" quiet="help?" />
          </h1>
          <div role="search" className="help-search">
            <Search size={21} aria-hidden />
            <input
              aria-label="Search help"
              placeholder="Search questions and guides"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            {query && (
              <button type="button" aria-label="Clear search" onClick={() => setQuery('')}>
                <X size={19} />
              </button>
            )}
          </div>
        </div>
      </header>
      <div className="page-shell help-list">
        <p className="sr-only" role="status">
          {count} matching questions{term && ` and ${guides} guides`}
        </p>
        {!term && (
          <nav className="help-guides" aria-label="Guides">
            {docGroups.map((group, i) => {
              const Icon = groupIcons[i] ?? BookOpen;
              return (
                <Link key={group.title} to={'/docs/' + group.docs[0].slug} data-reveal>
                  <Icon size={26} strokeWidth={1.8} aria-hidden />
                  <strong>{group.title}</strong>
                  <span>{group.docs.map((doc) => doc.title).join(', ')}</span>
                </Link>
              );
            })}
            <Link to="/docs" data-reveal className="help-all">
              <strong>All documentation</strong>
              <ArrowRight size={24} aria-hidden />
            </Link>
          </nav>
        )}
        {term && <DocResults query={term} />}
        {term && !count && !guides && (
          <div className="empty-state">
            <CircleHelp />
            <h2>Nothing found</h2>
            <p>Try “billing”, “devices” or “editor”.</p>
            <button className="text-button" onClick={() => setQuery('')}>
              Show all topics
            </button>
          </div>
        )}
        {results.map(({ icon: Icon, title, questions, link, action }) => (
          <section
            className="faq"
            data-reveal
            key={title}
            id={link === '/account/billing' ? 'plans' : undefined}
          >
            <div>
              <Icon size={24} />
              <h2>{title}</h2>
              <Link className="inline-link" to={link}>
                {action} <ArrowUpRight size={16} />
              </Link>
            </div>
            <div>
              {questions.map(([q, a]) => (
                <Question key={q} question={q} answer={a} />
              ))}
            </div>
          </section>
        ))}
        <Contact />
      </div>
    </section>
  );
}

const waitlistQuestions = [
  [
    'My code didn’t arrive.',
    'Check your spam folder and that the email address is right. Codes can take a minute. Then choose Send a new code. Only the newest one works.',
  ],
  [
    'How do I get back to my ticket?',
    'On the waitlist page, choose Already joined? Enter here. Use the email you joined with, and type the code we send you.',
  ],
  [
    'How does my place change?',
    'When a friend joins with your link, you pass everyone who brought fewer friends. Someone else can pass you the same way.',
  ],
  [
    'My friend joined, but it didn’t count.',
    'They need to open your link, confirm their own email and finish joining. A second address for the same inbox doesn’t count, and neither does someone who had already joined.',
  ],
  [
    'When do I get in?',
    'We let people in from the front of the line and email you when it’s your turn. We can’t promise a date.',
  ],
  [
    'I used the wrong email.',
    'Leave the waitlist in Settings, then join again with the right one. You’ll start at the back.',
  ],
  ['Do I have to pay?', 'No. Joining is free, and it doesn’t start a subscription.'],
];
/** Help before the doors open. It answers questions about the line and nothing behind it. */
export function WaitlistHelp() {
  return (
    <WaitlistFrame title="Help" intro="Answers about the waitlist.">
      <div className="waitlist-help">
        <section>
          {waitlistQuestions.map(([q, a]) => (
            <Question key={q} question={q} answer={a} />
          ))}
        </section>
        <Contact />
      </div>
    </WaitlistFrame>
  );
}
