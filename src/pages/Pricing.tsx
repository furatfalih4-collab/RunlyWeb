import { Link } from 'react-router-dom';
import { Check, ChevronDown } from 'lucide-react';
import { subscriptions } from '../../shared/subscriptions';
import './pricing.css';

const features = {
  starter: [
    'Standard AI models',
    'Project instructions and shared files',
    'Website previews and code export',
  ],
  studio: ['Everything in Starter', 'Access to premium models', 'More monthly usage for builds'],
  pro: [
    'Everything in Studio',
    'Highest monthly usage allowance',
    'More room for parallel projects',
  ],
};
const descriptions = {
  starter: 'For your first site or app.',
  studio: 'For building and refining every week.',
  pro: 'For working across several projects.',
};

export function Pricing({
  waiting = false,
  member = false,
}: {
  waiting?: boolean;
  member?: boolean;
}) {
  return (
    <section className="plan-page" aria-labelledby="rates">
      <h1 id="rates">Pricing</h1>
      <p>
        {waiting
          ? 'Joining the beta waitlist is free. Choose a monthly plan after launch.'
          : 'Choose a monthly plan based on how often you build.'}
      </p>
      <div className="plan-lineup">
        {subscriptions.map((plan) => (
          <article key={plan.id} data-plan={plan.id}>
            <h2>{plan.name}</h2>
            <p>{descriptions[plan.id]}</p>
            <div className="rate">
              <strong>${plan.dollars}</strong> / month
            </div>
            <Link to={member ? '/' : '/signup'}>
              {member ? 'View my spot' : waiting ? 'Join waitlist' : 'Create account'}
            </Link>
            <ul>
              {features[plan.id].map((f) => (
                <li key={f}>
                  <Check />
                  {f}
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>
      <div className="plan-notes">
        <details>
          <summary>
            Which plan should I start with?
            <ChevronDown />
          </summary>
          <p>
            Starter includes standard models for chat and builds. Choose Studio for premium models
            or Pro for the largest monthly allowance.
          </p>
        </details>
        <details>
          <summary>
            What happens when I sign up?
            <ChevronDown />
          </summary>
          <p>
            {waiting
              ? 'Confirm your email to see your place on the waitlist. Your place is independent of the plan you’re looking at.'
              : 'You can start a conversation after signing in. Manage your plan from Usage & billing.'}{' '}
            Creating an account doesn’t start a paid subscription.
          </p>
        </details>
      </div>
    </section>
  );
}
