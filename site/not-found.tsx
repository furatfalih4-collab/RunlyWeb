import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Words } from './ui';

/** The zero is a loop, and the train on it is as lost as the visitor. */
function Loop() {
  return (
    <svg className="lost-loop" viewBox="0 0 220 260" aria-hidden>
      <g className="lost-ties">
        {Array.from({ length: 36 }, (_, i) => (
          <path key={i} d="M110 8v18" transform={`rotate(${i * 10} 110 122)`} />
        ))}
      </g>
      <circle className="lost-spine" cx="110" cy="122" r="96" />
      <circle className="lost-rail" cx="110" cy="122" r="112" />
      <path className="lost-legs" d="M62 216 44 260M158 216l18 44" />
      <g className="lost-train">
        {[0, 1, 2].map((car) => (
          <g key={car} transform={`rotate(${car * -19} 110 122)`}>
            <rect x="95" y="26" width="30" height="20" rx="7" />
            <circle cx="110" cy="54" r="7" />
          </g>
        ))}
      </g>
    </svg>
  );
}

export function NotFound({ help = '/support' }: { help?: string }) {
  return (
    <section className="lost page-shell">
      <div className="lost-number" aria-hidden>
        <span>4</span>
        <Loop />
        <span>4</span>
      </div>
      <h1>
        <Words text="This track goes" quiet="in circles." />
      </h1>
      <p>We can’t find that page. It may have moved, or the address has a typo.</p>
      <div>
        <Link className="btn btn-primary" to="/">
          Take me home <ArrowRight size={18} aria-hidden />
        </Link>
        <Link className="btn btn-secondary" to={help}>
          Get help
        </Link>
      </div>
    </section>
  );
}
