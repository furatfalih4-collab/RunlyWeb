import { useLayoutEffect, useRef } from 'react';
import { gsap } from 'gsap';
import { Sky } from '../pages/WaitlistSky';
import './atmosphere.css';

export const savedTheme = () =>
  localStorage.getItem('runly-theme') ||
  (localStorage.getItem('runly-sky') === 'night' ? 'dark' : 'light');
export function Atmosphere({ theme }: { theme: string }) {
  if (localStorage.getItem('runly-plain') === 'yes') return null;
  return (
    <Sky
      day={theme === 'light'}
      paused={
        localStorage.getItem('runly-sky-motion') === 'no' ||
        localStorage.getItem('runly-reduce-motion') === 'yes'
      }
    />
  );
}

// Scope animations to newly mounted surfaces. Text entry and streamed updates never replay a route transition.
export function useSurfaceMotion(path: string) {
  const host = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = host.current;
    if (path.startsWith('/chat/') || !el || localStorage.getItem('runly-reduce-motion') === 'yes')
      return;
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
          ':scope > header,:scope > nav,:scope > section,:scope > .workbench,:scope > .new-chat-center > *, :scope > .hub-list, :scope > .project-rows',
        );
        if (groups.length)
          motion = gsap.from(groups, {
            y: 7,
            opacity: 0,
            duration: 0.34,
            ease: 'power3.out',
            stagger: { amount: 0.08 },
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
  }, [path]);
  return host;
}
