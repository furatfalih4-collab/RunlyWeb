import { ProductArt } from './ProductArt';
import { examples } from './guideRoutes';
import { GuideIcon } from './GuideIcon';
import { Check, Wrench } from 'lucide-react';

export function GuideArt({ name }: { name: string }) {
  return (
    <div className="guide-art" aria-hidden="true" data-art={name}>
      {examples.some(([title]) => title === name) ? (
        <ProductArt name={name} />
      ) : name === 'Small businesses' ? (
        <div className="work-order">
          <Wrench />
          <b>Repair request</b>
          <span>Service</span>
          <strong>Bicycle tune-up</strong>
          <span>Priority</span>
          <strong>Same day</strong>
          <Check />
        </div>
      ) : name === 'Creators' ? (
        <svg className="ceramics" viewBox="0 0 420 200">
          <defs>
            <linearGradient id="clay">
              <stop stopColor="#b46543" />
              <stop offset=".38" stopColor="#e49061" />
              <stop offset="1" stopColor="#81412e" />
            </linearGradient>
            <linearGradient id="stone">
              <stop stopColor="#dfc5a4" />
              <stop offset=".34" stopColor="#fffae9" />
              <stop offset="1" stopColor="#ac8971" />
            </linearGradient>
          </defs>
          <ellipse cx="217" cy="171" rx="153" ry="8" fill="#643327" opacity=".17" />
          <g>
            <path
              d="M180 27h56c-9 52 42 40 42 92q0 32-30 49h-78q-30-17-30-49c0-52 49-40 40-92"
              fill="url(#clay)"
            />
            <ellipse cx="208" cy="27" rx="28" ry="4" fill="#713623" />
          </g>
          <g>
            <path
              d="M98 69h38v26q42 9 42 43 0 24-28 35H84q-28-11-28-35 0-34 42-43Z"
              fill="url(#stone)"
            />
            <ellipse cx="117" cy="69" rx="19" ry="3" fill="#94785f" />
          </g>
          <g>
            <path d="M245 125h126q-3 34-46 48h-34q-43-14-46-48" fill="url(#stone)" />
            <ellipse cx="308" cy="125" rx="63" ry="6" fill="#b09578" />
          </g>
        </svg>
      ) : name === 'Side projects' ? (
        <svg viewBox="0 0 440 200" className="walk-map" preserveAspectRatio="xMidYMid slice">
          <path d="M-12 172Q150 56 212 112T465 15" stroke="#79bfd4" strokeWidth="38" fill="none" />
          <path
            d="M0 40 180 78 400 0M39 0l72 200M370 200 330 0M0 200l340-50 120 22"
            fill="none"
            stroke="#fff"
            strokeWidth="7"
          />
          <path
            className="walking-trail"
            pathLength="1"
            d="M70 48 180 78 274 44Q315 33 325 67L350 151 236 165"
            fill="none"
            stroke="#144f49"
            strokeWidth="5"
            strokeLinejoin="round"
          />
          <g fill="white" stroke="#144f49" strokeWidth="5">
            <circle cx="70" cy="48" r="8" />
            <circle cx="236" cy="165" r="8" />
          </g>
        </svg>
      ) : (
        <div className="guide-stack">
          <i />
          <i />
          <div>
            <GuideIcon name={name} />
          </div>
        </div>
      )}
    </div>
  );
}
