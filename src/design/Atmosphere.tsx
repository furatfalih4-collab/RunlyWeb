import { useLayoutEffect, useRef } from 'react';
import { gsap } from 'gsap';
import { Sky } from '../pages/WaitlistSky';
import './atmosphere.css';

export const savedTheme = () =>
  localStorage.getItem('runly-theme') ||
  (localStorage.getItem('runly-sky') === 'night' ? 'dark' : 'light');
export function Atmosphere({
  theme,
  plain,
  paused,
}: {
  theme: string;
  plain: boolean;
  paused: boolean;
}) {
  return plain ? null : <Sky day={theme === 'light'} paused={paused} />;
}

// Scope animations to newly mounted surfaces. Text entry and streamed updates never replay a route transition.
export function useSurfaceMotion(path: string, reduced: boolean) {
  const host = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = host.current;
    if (path.startsWith('/chat/') || !el || reduced) return;
    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const section = el.querySelector('main');
      if (!section) return;
      let motion: gsap.core.Tween | undefined;
      const reveal = () => {
        const panel = section.querySelector(
          ':scope > :is(.hub-page,.page,.projects-page,.new-chat-page,.workspace,.plan-page)',
        );
        if (!panel) return false;
        const groups = panel.querySelectorAll(
          ':scope > header, :scope > nav, :scope > section, :scope > .workbench, :scope > .new-chat-center > *, :scope > .hub-list, :scope > .project-rows, :scope > .page-heading, :scope > .studio-create, :scope > .hub-toolbar, :scope > .settings-layout .account-section:nth-child(-n+3)',
        );
        if (groups.length)
          motion = gsap.from(groups, {
            y: 9,
            opacity: 0.5,
            duration: 0.38,
            ease: 'power3.out',
            stagger: { amount: Math.min(0.14, groups.length * 0.035) },
            clearProps: 'transform,opacity',
          });
        return true;
      };
      const observer = new MutationObserver(() => {
        if (reveal()) observer.disconnect();
      });
      if (!reveal()) observer.observe(section, { childList: true });
      return () => {
        observer.disconnect();
        motion?.revert();
      };
    });
    return () => mm.revert();
  }, [path, reduced]);
  return host;
}
