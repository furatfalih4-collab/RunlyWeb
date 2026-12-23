import { Link, Outlet } from 'react-router-dom';
import { CircleHelp } from 'lucide-react';
import { Shot } from './shots';
import { Clouds } from './sky';
import { Wordmark } from './ui';

export function AccountFrame() {
  return (
    <main className="sign-scene">
      <header className="sign-nav">
        <Wordmark />
        <Link to="/support">
          <CircleHelp size={16} aria-hidden />
          Help center
        </Link>
      </header>
      <div className="sign-sky" aria-hidden>
        <Clouds />
        <div className="sign-window">
          <Shot name="runtime-chat-window" eager />
        </div>
      </div>
      <section className="sign-sheet">
        <Outlet />
      </section>
    </main>
  );
}
