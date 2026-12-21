import { type ReactNode, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import './sign-in.css';

export function SignInScene({
  children,
  home,
  desktop,
}: {
  children: ReactNode;
  home?: boolean;
  desktop?: boolean;
}) {
  useEffect(() => {
    if (!desktop) return;
    const bridge = (
      window as Window & { chrome?: { webview?: { postMessage: (message: string) => void } } }
    ).chrome?.webview;
    bridge?.postMessage('runly:dark');
  }, [desktop]);
  return (
    <main className={'sign-scene' + (desktop ? ' desktop-signin' : '')} data-theme="dark">
      <div aria-hidden className="sign-horizon" />
      {home && (
        <Link to="/" className="sign-home">
          <ArrowLeft size={16} /> Runly
        </Link>
      )}
      <section className="sign-sheet">
        <div className="sign-emblem" aria-hidden>
          <svg
            viewBox="0 0 64 64"
            fill="none"
            stroke="currentColor"
            strokeWidth="9.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M15 15H40C50 15 53.5 26 45 32M15 43L26 33L44 51" />
          </svg>
        </div>
        {children}
      </section>
    </main>
  );
}
