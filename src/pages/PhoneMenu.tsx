import { SkyAvatar } from './SkyAvatar';
import type { AvatarId } from '../../shared/avatars';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { gsap } from 'gsap';
import { Mark } from '../components';
import { examples, solutions, type Guide } from './WaitlistSky';
import './phone-menu.css';

const small = '(max-width: 760px)';
export function usePhoneMenu() {
  const [phone, setPhone] = useState(() => matchMedia(small).matches);
  useEffect(() => {
    const query = matchMedia(small);
    const sync = () => setPhone(query.matches);
    sync();
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, []);
  return phone;
}

type Props = {
  avatar?: AvatarId | null;
  access: boolean;
  show: (panel: Guide) => void;
  signedIn: boolean;
  busy: boolean;
  reduced: boolean;
  logout: () => void;
};

function Lines() {
  return (
    <svg aria-hidden viewBox="0 0 20 20" stroke="currentColor" strokeLinecap="round">
      <path d="M3 8H17M3 12H17" />
    </svg>
  );
}

export function PhoneMenu({ avatar, access, show, signedIn, busy, reduced, logout }: Props) {
  const [open, setOpen] = useState(false);
  const [section, expand] = useState<string>();
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const closing = useRef<gsap.core.Tween | null>(null);
  const animated = () => !reduced && !matchMedia('(prefers-reduced-motion:reduce)').matches;
  useLayoutEffect(() => {
    if (!open) return;
    const sheet = dialog.current!;
    sheet.showModal();
    closeButton.current?.focus({ preventScroll: true });
    const ctx = gsap.context(() => {
      if (!animated()) return;
      gsap
        .timeline({ defaults: { ease: 'power3.out' } })
        .from(sheet, { opacity: 0, y: -8, duration: 0.26, clearProps: 'transform,opacity' })
        .from(
          '.phone-row',
          { y: -9, opacity: 0, duration: 0.32, stagger: 0.026, clearProps: 'transform,opacity' },
          0.045,
        )
        .from(
          '.phone-bottom',
          { y: 12, opacity: 0, duration: 0.33, clearProps: 'transform,opacity' },
          0.11,
        );
    }, sheet);
    return () => {
      ctx.revert();
      closing.current?.kill();
      closing.current = null;
      sheet.close();
    };
  }, [open, reduced]);

  function close(next?: () => void) {
    if (closing.current) return;
    function done() {
      dialog.current?.close();
      expand(undefined);
      setOpen(false);
      next?.();
    }
    if (!animated() || !dialog.current?.open) {
      done();
      return;
    }
    closing.current = gsap.to(dialog.current, {
      y: -8,
      opacity: 0,
      ease: 'power2.inOut',
      duration: 0.17,
      overwrite: true,
      onComplete: done,
    });
  }
  const visit = (panel: Guide) => close(() => show(panel));
  function actions(bottom = false) {
    if (access)
      return (
        <Link className="phone-primary" to="/workspace" onClick={() => close()}>
          {avatar && <SkyAvatar avatar={avatar} />}Workspace
        </Link>
      );
    if (signedIn)
      return (
        <>
          <button className="phone-secondary" disabled={busy} onClick={() => close(logout)}>
            Sign out
          </button>
          {bottom && (
            <Link to="/" className="phone-primary" onClick={() => close()}>
              My spot
            </Link>
          )}
        </>
      );
    return (
      <>
        <Link className="phone-secondary" to="/login" onClick={() => close()}>
          Log in
        </Link>
        <Link className="phone-primary" to="/signup" onClick={() => close()}>
          Get started
        </Link>
      </>
    );
  }
  return (
    <>
      <div className="phone-actions" role="navigation" aria-label="Waitlist navigation">
        {actions()}
        <button
          className="phone-toggle"
          aria-label="Open menu"
          aria-expanded={open}
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
        >
          <Lines />
        </button>
      </div>
      {open && (
        <dialog
          className="phone-menu"
          ref={dialog}
          aria-label="Explore Runly"
          onCancel={(e) => {
            e.preventDefault();
            close();
          }}
        >
          <div className="phone-top">
            <Link to="/" className="night-logo" onClick={() => close()}>
              <Mark />
              Runly
            </Link>
            <div className="phone-actions">
              {actions()}
              <button
                className="phone-toggle"
                ref={closeButton}
                aria-label="Close menu"
                onClick={() => close()}
              >
                <Lines />
              </button>
            </div>
          </div>
          <div className="phone-scroll">
            {access && (
              <>
                {['Product', 'Solutions', 'Resources'].map((label) => {
                  const expanded = section === label;
                  return (
                    <section className="phone-row" key={label}>
                      <button
                        onClick={() => expand(expanded ? undefined : label)}
                        aria-controls={'sub-' + label}
                        aria-expanded={expanded}
                      >
                        {label}
                        <ChevronRight />
                      </button>
                      <div className="phone-sub" id={'sub-' + label} inert={!expanded}>
                        <div>
                          {label !== 'Resources'
                            ? (label === 'Product' ? examples : solutions).map(
                                ([title, , text], i) => (
                                  <details key={title}>
                                    <summary>
                                      <span className="product-number">
                                        {String(i + 1).padStart(2, '0')}
                                      </span>
                                      {title}
                                    </summary>
                                    <p>
                                      <strong>Coming soon</strong>
                                      {text}
                                    </p>
                                  </details>
                                ),
                              )
                            : (
                                [
                                  'How it works',
                                  'Documentation',
                                  'Blog',
                                  'What’s new',
                                  'About',
                                  'Careers',
                                  'Cookies',
                                ] as const
                              ).map((item) => (
                                <button key={item} onClick={() => visit(item)}>
                                  {item}
                                </button>
                              ))}
                        </div>
                      </div>
                    </section>
                  );
                })}
                <div className="phone-row">
                  <Link to="/pricing" onClick={() => close()}>
                    Pricing
                  </Link>
                </div>
              </>
            )}
            {(access
              ? (['Community', 'Help', 'Security', 'Settings'] as const)
              : (['Help', 'Settings', 'Cookies'] as const)
            ).map((label) => (
              <div className="phone-row" key={label}>
                <button onClick={() => visit(label)}>{label}</button>
              </div>
            ))}
          </div>
          <div className="phone-actions phone-bottom">{actions(true)}</div>
        </dialog>
      )}
    </>
  );
}
