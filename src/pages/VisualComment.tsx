import { useEffect, useRef, useState, type RefObject } from 'react';
import { ArrowUp, CornerLeftUp, MousePointer2, Type, Image, X } from 'lucide-react';
import { elementInfo, type VisualTarget } from '../../shared/selection';
import type { ProjectFile } from '../../shared/types';
import './visual-comment.css';

export function VisualComment({
  frame,
  file,
  busy,
  send,
}: {
  frame: RefObject<HTMLIFrameElement | null>;
  file: ProjectFile;
  busy: boolean;
  send: (note: string, target: VisualTarget) => Promise<void>;
}) {
  const [picking, setPicking] = useState(false);
  const [target, select] = useState<VisualTarget>();
  const [note, write] = useState('');
  const [error, report] = useState('');
  const editor = useRef<HTMLTextAreaElement>(null);
  const [top, place] = useState(false);
  const [pending, wait] = useState(false);
  function close() {
    setPicking(false);
    select(undefined);
    report('');
    write('');
  }
  useEffect(() => {
    if (!picking) return;
    const iframe = frame.current;
    const child = iframe?.contentWindow;
    if (!child) return;
    function message(e: MessageEvent) {
      if (e.source !== child || e.origin !== 'null') return;
      if (e.data?.type === 'runly:cancel') return close();
      if (e.data?.type !== 'runly:picked') return;
      const item = elementInfo.safeParse(e.data.item);
      if (!item.success) return;
      select({ ...item.data, path: file.path, revision: file.updated_at });
      report('');
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    const start = () => child.postMessage({ type: 'runly:inspect', action: 'start' }, '*');
    iframe?.addEventListener('load', start);
    window.addEventListener('message', message);
    window.addEventListener('keydown', escape);
    start();
    return () => {
      iframe?.removeEventListener('load', start);
      window.removeEventListener('message', message);
      window.removeEventListener('keydown', escape);
      child.postMessage({ type: 'runly:inspect', action: 'stop' }, '*');
    };
  }, [frame, picking, file.path, file.updated_at]);
  useEffect(() => {
    if (target) editor.current?.focus({ preventScroll: true });
  }, [target]);
  async function submit() {
    if (!target || !note.trim() || busy || pending) return;
    wait(true);
    report('');
    try {
      await send(note.trim(), target);
      close();
    } catch (e) {
      report((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="visual-comment" data-top={top} data-selecting={picking}>
      {!target ? (
        <div className="pick-dock">
          <button
            type="button"
            aria-label={picking ? 'Cancel selection' : 'Select element'}
            aria-pressed={picking}
            className="pick-element"
            disabled={busy && !picking}
            onClick={() => (picking ? close() : setPicking(true))}
          >
            <MousePointer2 />
            {picking ? 'Pick an element' : 'Select'}
            {picking && <X />}
          </button>
          {!picking && (
            <>
              <button
                disabled={busy}
                onClick={() => {
                  write('Replace this text with ');
                  setPicking(true);
                }}
              >
                <Type />
                Edit text
              </button>
              <button
                disabled={busy}
                onClick={() => {
                  write('Replace this image with ');
                  setPicking(true);
                }}
              >
                <Image />
                Swap photo
              </button>
            </>
          )}
        </div>
      ) : (
        <form
          aria-label="Visual comment"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <div>
            <MousePointer2 />
            <strong title={target.selector}>
              {target.tag} {target.text ? ' · ' + target.text : target.selector}
            </strong>
            {!['html', 'body'].includes(target.tag) && (
              <button
                type="button"
                title="Select parent"
                aria-label="Select parent"
                onClick={() =>
                  frame.current?.contentWindow?.postMessage(
                    { type: 'runly:inspect', action: 'parent' },
                    '*',
                  )
                }
              >
                <CornerLeftUp />
              </button>
            )}
            <button type="button" aria-label="Cancel comment" onClick={close}>
              <X />
            </button>
          </div>
          <textarea
            ref={editor}
            rows={2}
            maxLength={2000}
            placeholder="What should change?"
            aria-label="Element comment"
            value={note}
            disabled={pending}
            onChange={(e) => write(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void submit();
              }
            }}
          />
          {error && <p role="alert">{error}</p>}
          <div>
            <button type="button" onClick={() => place((v) => !v)}>
              Move to {top ? 'bottom' : 'top'}
            </button>
            <button type="submit" disabled={busy || pending || !note.trim()}>
              {pending ? 'Sending…' : 'Ask Runly'} <ArrowUp />
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
