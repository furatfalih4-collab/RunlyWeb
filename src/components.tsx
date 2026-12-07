import { useEffect, useRef, type ReactNode } from 'react';
import { X, Check, ChevronDown, Clock, CircleAlert } from 'lucide-react';
import { gsap } from 'gsap';
export function Mark({ large = false }: { large?: boolean }) {
  return <img className={'mark' + (large ? ' large' : '')} src="/brand/mark.png" alt="" />;
}
export function Empty({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <span className="empty-signature" aria-hidden="true">
        <Mark />
      </span>
      <h3>{title}</h3>
      <p>{children}</p>
      {action}
    </div>
  );
}
export function Loading() {
  return (
    <div className="loading" role="status">
      <span className="loading-glyph" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      <span>Opening workspace</span>
    </div>
  );
}
export function Modal({
  title,
  children,
  close,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    const tween =
      dialog && !matchMedia('(prefers-reduced-motion:reduce)').matches
        ? gsap.fromTo(
            dialog,
            { opacity: 0, y: 12, scale: 0.99 },
            { opacity: 1, y: 0, scale: 1, duration: 0.25, ease: 'power2.out', clearProps: 'all' },
          )
        : null;
    return () => {
      tween?.kill();
      dialog?.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={wide ? 'modal wide' : 'modal'}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <header>
        <h2>{title}</h2>
        <button className="icon-button" aria-label="Close dialog" onClick={close}>
          <X />
        </button>
      </header>
      {children}
    </dialog>
  );
}
export function Select({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  children: ReactNode;
}) {
  return (
    <span className="select-wrap">
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
      <ChevronDown aria-hidden="true" />
    </span>
  );
}
export function Status({ status }: { status: string }) {
  return (
    <span className={'status ' + status}>
      {status === 'completed' ? (
        <Check />
      ) : ['running', 'waiting', 'queued'].includes(status) ? (
        <span className="status-working" aria-hidden="true" />
      ) : ['failed', 'critical', 'review'].includes(status) ? (
        <CircleAlert />
      ) : status === 'scheduled' ? (
        <Clock />
      ) : null}
      {(
        {
          waiting: 'Processing',
          running: 'Working',
          queued: 'Queued',
          completed: 'Complete',
          failed: 'Needs attention',
          cancelled: 'Cancelled',
        } as Record<string, string>
      )[status] || status}
    </span>
  );
}
export function ErrorNotice({ message }: { message: string }) {
  return (
    <div className="error-notice" role="alert">
      {message}
    </div>
  );
}
