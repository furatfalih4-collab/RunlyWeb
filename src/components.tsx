import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Eye, EyeOff, X, Check, ChevronDown, Clock, CircleAlert } from 'lucide-react';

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
  scrollBody = false,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  wide?: boolean;
  scrollBody?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  function dismiss() {
    const dialog = ref.current;
    if (
      !dialog?.closest('.night') ||
      dialog.closest('[data-reduce=true]') ||
      matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      close();
      return;
    }
    if (dialog.dataset.closing) return;
    dialog.dataset.closing = 'yes';
    dialog.animate(
      [
        { opacity: 1, transform: 'none' },
        { opacity: 0, transform: 'translateY(7px) scale(.985)' },
      ],
      { duration: 155, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'forwards' },
    ).onfinish = () => {
      if (dialog.isConnected) close();
    };
  }
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => {
      dialog?.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={wide ? 'modal wide' : 'modal'}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          const r = e.currentTarget.getBoundingClientRect();
          if (
            e.clientX < r.left ||
            e.clientX > r.right ||
            e.clientY < r.top ||
            e.clientY > r.bottom
          )
            dismiss();
        }
      }}
    >
      <header>
        <h2>{title}</h2>
        <button type="button" className="icon-button" aria-label="Close dialog" onClick={dismiss}>
          <X />
        </button>
      </header>
      {scrollBody ? <div className="sheet-scroll">{children}</div> : children}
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
export function PasswordField({
  label,
  hint,
  ...props
}: Omit<ComponentProps<'input'>, 'type' | 'id'> & { label: string; hint?: string }) {
  const [visible, show] = useState(false);
  const id = useId();
  const control = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const form = control.current?.form;
    const mask = () => show(false);
    form?.addEventListener('reset', mask);
    return () => form?.removeEventListener('reset', mask);
  }, []);
  const action = (visible ? 'Hide ' : 'Show ') + label.toLowerCase();
  return (
    <div className="password-field">
      <label htmlFor={id}>{label}</label>
      <div className="password-control">
        <input
          {...props}
          ref={control}
          id={id}
          aria-describedby={hint ? id + '-hint' : undefined}
          type={visible ? 'text' : 'password'}
          autoCapitalize="none"
          spellCheck={false}
        />
        <button
          type="button"
          aria-controls={id}
          aria-label={action}
          title={action}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => show((value) => !value)}
        >
          {visible ? <EyeOff aria-hidden size={18} /> : <Eye aria-hidden size={18} />}
        </button>
      </div>
      {hint && <small id={id + '-hint'}>{hint}</small>}
    </div>
  );
}
