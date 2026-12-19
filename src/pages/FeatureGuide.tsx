import './guides.css';
import { GuideArt } from './GuideArt';
import { GuideIcon } from './GuideIcon';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ClipboardCheck, ListChecks, Plus } from 'lucide-react';
import { examples, solutions, featurePath, guidePaths, type Feature } from './guideRoutes';
import type { Launch } from './Landing';

const additions: Record<string, string> = {
  'Small businesses': 'Send the customer a summary before they confirm the request.',
  'Side projects': 'Include a short accessible route with step-free access.',
  Creators: 'Show available pieces first and let visitors filter by material.',
  Websites: 'Add keyboard navigation and captions to the image gallery.',
  Apps: 'Let customers reschedule without losing the original time until they confirm.',
  Automations: 'Show a preview before I copy the message.',
  Projects: 'Include a short checklist for reviewing new copy.',
  Previews: 'Show a clear empty state on dates with no classes.',
  Files: 'Include a README with local setup instructions.',
};
export function FeatureGuide({
  feature,
  launch,
  waiting,
}: {
  feature: Feature;
  launch: Launch;
  waiting: boolean;
}) {
  const [name, summary, example, first, test] = feature;
  const [brief, setBrief] = useState(example);
  const extra = additions[name];
  return (
    <div className="feature-guide">
      <p className="feature-summary">{summary}.</p>
      <div className="feature-steps">
        <section>
          <span className="guide-icon">
            <ListChecks />
          </span>
          <h2>Plan the first version</h2>
          <p>{first}</p>
        </section>
        <section>
          <span className="guide-icon">
            <ClipboardCheck />
          </span>
          <h2>Check the result</h2>
          <p>{test}</p>
        </section>
        <Link className="feature-docs" to="/docs?topic=check-a-build">
          How to review a build <ArrowRight />
        </Link>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (brief.trim() && !launch.busy)
            void launch.start(brief, name === 'Automations' ? 'automation' : 'app');
        }}
      >
        <GuideArt name={name} />
        <label>
          Try this brief
          <textarea
            rows={3}
            value={brief}
            onChange={(e) => setBrief(e.target.value)}
            required
            maxLength={4000}
          />
        </label>
        {extra && !brief.includes(extra) && brief.length + extra.length < 4000 && (
          <button
            type="button"
            className="brief-add"
            onClick={() => setBrief((brief.trim() + ' ' + extra).trim())}
          >
            <Plus />
            {extra}
          </button>
        )}
        {waiting ? (
          <Link className="night-primary" to="/">
            View my waitlist spot
          </Link>
        ) : (
          <button className="night-primary" disabled={!brief.trim() || launch.busy}>
            Start building <ArrowRight />
          </button>
        )}
        {launch.error && <p role="alert">{launch.error}</p>}
      </form>
    </div>
  );
}
export function Directory({ section }: { section: string }) {
  return (
    <div className="guide-directory" data-directory={section}>
      {section === '/resources'
        ? Object.entries(guidePaths).map(([name, path]) => (
            <Link key={path} to={path}>
              <GuideIcon name={name} />
              <span>
                <strong>{name}</strong>
              </span>
              <ArrowRight aria-hidden />
            </Link>
          ))
        : (section === '/solutions' ? solutions : examples).map(([name, summary]) => (
            <Link key={name} to={featurePath(name)}>
              <GuideArt name={name} />
              <span>
                <strong>{name}</strong>
                <small>{summary}</small>
              </span>
              <ArrowRight aria-hidden />
            </Link>
          ))}
    </div>
  );
}
