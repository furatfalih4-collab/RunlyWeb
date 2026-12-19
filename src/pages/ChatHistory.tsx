import { memo, useLayoutEffect, useEffect, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { Message } from '../../shared/types';
import { api } from '../api';

// Do not reparse earlier Markdown while typing or receiving token events.
export const HistoryMessage = memo(
  function HistoryMessage({ item }: { item: Message }) {
    return (
      <article className={'message ' + item.role}>
        {item.role === 'assistant' ? (
          <div className="reply-by">
            <span />
            Runly
          </div>
        ) : (
          <span className="sr-only">You</span>
        )}
        <div className="markdown">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{item.content}</ReactMarkdown>
        </div>
        <div className="phone-time">
          <time dateTime={new Date(item.created_at).toISOString()}>
            {new Date(item.created_at).toLocaleTimeString(undefined, {
              hour: 'numeric',
              minute: '2-digit',
            })}
          </time>
        </div>
      </article>
    );
  },
  (prev, next) => prev.item.id === next.item.id && prev.item.content === next.item.content,
);

export function useChatScroll(ready: boolean) {
  const end = useRef<HTMLDivElement>(null),
    follow = useRef(true);
  useLayoutEffect(() => {
    const pane = end.current?.parentElement;
    if (!pane) return;
    const scroll = () => {
      if (follow.current && pane.clientHeight) pane.scrollTop = pane.scrollHeight;
    };
    const observe = () => {
      if (pane.clientHeight)
        follow.current = pane.scrollHeight - pane.clientHeight - pane.scrollTop < 48;
    };
    const size = new ResizeObserver(scroll);
    size.observe(pane);
    const changes = new MutationObserver(scroll);
    changes.observe(pane, { subtree: true, childList: true, characterData: true });
    pane.addEventListener('scroll', observe, { passive: true });
    scroll();
    return () => {
      size.disconnect();
      changes.disconnect();
      pane.removeEventListener('scroll', observe);
    };
  }, [ready]);
  return { end, follow };
}

// Queue draft saves in edit order and drain the last edit on navigation.
export function useDraft(chatId: string | undefined, report: (s: string) => void) {
  const pending = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const queue = useRef(Promise.resolve());
  const latest = useRef<string | undefined>(undefined);
  function flush() {
    clearTimeout(pending.current);
    const draft = latest.current;
    if (draft === undefined) return queue.current;
    latest.current = undefined;
    queue.current = queue.current
      .then(() =>
        api('/chats/' + chatId, {
          method: 'PATCH',
          body: JSON.stringify({ draft }),
          keepalive: true,
        }),
      )
      .catch(() => report('Your draft could not be saved.'));
    return queue.current;
  }
  useEffect(() => {
    const save = () => {
      void flush();
    };
    window.addEventListener('pagehide', save);
    return () => {
      window.removeEventListener('pagehide', save);
      save();
    };
  }, [chatId]);
  function schedule(draft: string) {
    clearTimeout(pending.current);
    latest.current = draft;
    pending.current = setTimeout(() => void flush(), 600);
  }
  return { schedule, flush };
}
