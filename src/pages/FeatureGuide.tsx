import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ClipboardCheck, ListChecks, SquarePen } from 'lucide-react';
import { examples, solutions, featurePath, guidePaths, type Feature } from './guideRoutes';
import type { Launch } from './Landing';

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
  return (
    <div className="feature-guide">
      <p className="feature-summary">{summary}</p>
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
        <span className="guide-icon">
          <SquarePen />
        </span>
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
    <div className="guide-directory">
      {section === '/resources'
        ? Object.entries(guidePaths).map(([name, path]) => (
            <Link key={path} to={path}>
              {name}
              <ArrowRight />
            </Link>
          ))
        : (section === '/solutions' ? solutions : examples).map(([name, summary]) => (
            <Link key={name} to={featurePath(name)}>
              <strong>{name}</strong>
              {summary}
              <ArrowRight />
            </Link>
          ))}
    </div>
  );
}
