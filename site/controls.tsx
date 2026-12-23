import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Check, ChevronDown } from 'lucide-react';

/** A menu for choosing one value. Use it instead of <select>, whose list cannot be styled. */
export function Choice({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const typed = useRef({ text: '', at: 0 });
  const [open, setOpen] = useState(false);
  const chosen = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );
  const [active, setActive] = useState(chosen);
  function show() {
    setActive(chosen);
    setOpen(true);
  }
  function pick(index: number) {
    setOpen(false);
    if (options[index].value !== value) onChange(options[index].value);
  }
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  useEffect(() => {
    if (open) list.current?.children[active]?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);
  // Focus stays on the button. aria-activedescendant tells a screen reader which row is current.
  function keys(event: KeyboardEvent) {
    const { key } = event;
    if (key === 'Tab') return setOpen(false);
    if (key === 'Escape' && open) {
      event.preventDefault();
      event.stopPropagation();
      return setOpen(false);
    }
    if (key === 'Enter' || key === ' ') {
      event.preventDefault();
      return open ? pick(active) : show();
    }
    const next = {
      ArrowDown: Math.min(options.length - 1, active + 1),
      ArrowUp: Math.max(0, active - 1),
      Home: 0,
      End: options.length - 1,
    }[key];
    if (next !== undefined) {
      event.preventDefault();
      return open ? setActive(next) : show();
    }
    if (key.length > 1 || event.ctrlKey || event.metaKey || event.altKey) return;
    const now = Date.now();
    typed.current = {
      text: (now - typed.current.at < 700 ? typed.current.text : '') + key.toLowerCase(),
      at: now,
    };
    const match = options.findIndex((option) =>
      option.label.toLowerCase().startsWith(typed.current.text),
    );
    if (match < 0) return;
    if (!open) show();
    setActive(match);
  }
  return (
    <div className="choice" ref={box} data-open={open}>
      <button
        type="button"
        role="combobox"
        ref={trigger}
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={id}
        aria-activedescendant={open ? id + '-' + active : undefined}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={keys}
        onBlur={() => setOpen(false)}
      >
        <span>{options[chosen]?.label}</span>
        <ChevronDown size={17} aria-hidden />
      </button>
      {open && (
        <ul role="listbox" id={id} aria-label={label} ref={list}>
          {options.map((option, index) => (
            <li
              key={option.value}
              id={id + '-' + index}
              role="option"
              aria-selected={index === chosen}
              data-active={index === active}
              onPointerMove={() => setActive(index)}
              // Keeps focus on the button, so its blur does not close the list first.
              onPointerDown={(event) => event.preventDefault()}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => pick(index)}
            >
              {option.label}
              {index === chosen && <Check size={17} strokeWidth={2.4} aria-hidden />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

type Question = { title: string; text: string; action: string };
/**
 * Asks before something that is hard to undo. Use it instead of window.confirm:
 * `if (await ask({ ... }))`, and render the returned element.
 */
export function useConfirm(): [(question: Question) => Promise<boolean>, ReactNode] {
  const [question, setQuestion] = useState<(Question & { answer: (yes: boolean) => void }) | null>(
    null,
  );
  const ask = (next: Question) =>
    new Promise<boolean>((resolve) => {
      setQuestion({
        ...next,
        answer: (yes) => {
          setQuestion(null);
          resolve(yes);
        },
      });
    });
  return [ask, question && <Alert {...question} />];
}
function Alert({ title, text, action, answer }: Question & { answer: (yes: boolean) => void }) {
  const id = useId();
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = box.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={box}
      role="alertdialog"
      className="account-sheet alert-sheet"
      aria-labelledby={id}
      aria-describedby={id + '-text'}
      onCancel={(event) => {
        event.preventDefault();
        answer(false);
      }}
    >
      <h2 id={id}>{title}</h2>
      <p id={id + '-text'}>{text}</p>
      <div>
        <button type="button" className="btn btn-secondary" onClick={() => answer(false)}>
          Cancel
        </button>
        <button type="button" className="btn btn-danger" onClick={() => answer(true)}>
          {action}
        </button>
      </div>
    </dialog>
  );
}
