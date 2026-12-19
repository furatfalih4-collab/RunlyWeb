import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { NavLink, Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Archive,
  ArchiveRestore,
  ArrowRight,
  ChevronRight,
  Folder,
  FolderInput,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  Settings2,
  SquarePen,
  Trash2,
} from 'lucide-react';
import type { Project, ProjectChat } from '../../shared/types';
import { api, post } from '../api';
import { useApp } from '../App';
import './history-menu.css';

type Item = Project | ProjectChat;
type Step = 'actions' | 'rename' | 'delete' | 'move';
type Target = { item: Item; anchor: HTMLElement; x: number; y: number; step: Step; route: string };
type Change = { item: Item; deleted: boolean; route: string };
const HistoryContext = createContext<{
  open: (event: MouseEvent<HTMLElement>, item: Item, step?: Step) => void;
  change?: Change;
}>(null!);
export const useHistoryMenu = () => useContext(HistoryContext);

export function HistoryProvider({
  children,
  projects,
}: {
  children: ReactNode;
  projects: Project[];
}) {
  const [target, setTarget] = useState<Target>();
  const [change, setChange] = useState<Change>();
  const { key } = useLocation();
  const { invalidateHistory } = useApp();
  // Browser Back must never reopen an old confirmation or reapply a previous edit.
  if (target && target.route !== key) setTarget(undefined);
  if (change && change.route !== key) setChange(undefined);
  function open(event: MouseEvent<HTMLElement>, item: Item, step: Step = 'actions') {
    event.preventDefault();
    const parentMenu = event.currentTarget.closest('details.workspace-menu');
    parentMenu?.removeAttribute('open');
    const anchor = parentMenu?.querySelector('summary') ?? event.currentTarget;
    const rect = anchor.getBoundingClientRect();
    const pointer = event.type === 'contextmenu' && (event.clientX || event.clientY);
    setTarget({
      item,
      anchor,
      step,
      route: key,
      x: pointer ? event.clientX : rect.left,
      y: pointer ? event.clientY : rect.bottom + 5,
    });
  }
  return (
    <HistoryContext.Provider value={{ open, change: change?.route === key ? change : undefined }}>
      {children}
      {target?.route === key && (
        <HistoryPopup
          key={target.item.id}
          target={target}
          projects={projects}
          close={() => setTarget(undefined)}
          changed={(item, deleted) => {
            setChange({ item, deleted, route: key });
            invalidateHistory();
          }}
        />
      )}
    </HistoryContext.Provider>
  );
}

export function HistoryChat({ chat }: { chat: ProjectChat }) {
  const { open } = useHistoryMenu();
  return (
    <div className="history-row" onContextMenu={(e) => open(e, chat)}>
      <NavLink className="history-chat" to={'/chat/' + chat.id} title={chat.name}>
        {!!chat.pinned && <Pin aria-label="Pinned" />}
        {chat.name}
      </NavLink>
      <HistoryOptions item={chat} />
    </div>
  );
}

export function ProjectSummary({
  project,
  current,
  children,
}: {
  project: Project;
  current: boolean;
  children: ReactNode;
}) {
  const { open } = useHistoryMenu();
  return (
    <summary data-current={current} onContextMenu={(e) => open(e, project)}>
      {children}
      <HistoryOptions item={project} label={'Manage ' + project.name} />
    </summary>
  );
}

export function HistoryOptions({ item, label }: { item: Item; label?: string }) {
  const { open } = useHistoryMenu();
  return (
    <button
      type="button"
      className="history-options"
      aria-label={label || 'Options for ' + item.name}
      aria-haspopup="menu"
      onClick={(event) => open(event, item)}
    >
      <MoreHorizontal />
    </button>
  );
}

function HistoryPopup({
  target,
  projects,
  close,
  changed,
}: {
  target: Target;
  projects: Project[];
  close: () => void;
  changed: (item: Item, deleted: boolean) => void;
}) {
  const { user, notify } = useApp();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { item, anchor } = target;
  const chat = 'project_id' in item ? item : undefined;
  const project = 'project_id' in item ? undefined : item;
  const kind = chat ? 'chat' : 'project';
  const role = chat?.project_role ?? project?.role;
  const writable = role === 'owner' || role === 'editor';
  const path = (chat ? '/chats/' : '/projects/') + item.id;
  const page = (chat ? '/chat/' : '/project/') + item.id;
  const [step, setStep] = useState(target.step);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const destinations = projects.filter((p) => p.role === 'owner' && p.id !== chat?.project_id);
  function dismiss() {
    close();
    const trigger = anchor.matches('button,summary,a')
      ? anchor
      : anchor.querySelector<HTMLElement>('.history-options, a');
    trigger?.focus({ preventScroll: true });
  }
  useLayoutEffect(() => {
    const el = panel.current!;
    function place() {
      const view = window.visualViewport;
      el.style.maxHeight = Math.max(96, (view?.height || innerHeight) - 16) + 'px';
      const { width, height } = el.getBoundingClientRect();
      const left = view?.offsetLeft || 0,
        top = view?.offsetTop || 0;
      const right = left + (view?.width || innerWidth),
        bottom = top + (view?.height || innerHeight);
      el.style.left = Math.max(left + 8, Math.min(target.x, right - width - 8)) + 'px';
      const y = target.y + height + 8 > bottom ? target.y - height - 8 : target.y;
      el.style.top = Math.max(top + 8, Math.min(y, bottom - height - 8)) + 'px';
    }
    function outside(event: Event) {
      const node = event.target;
      if (node instanceof Node && !el.contains(node) && !busy) close();
    }
    place();
    const observer = new ResizeObserver(place);
    observer.observe(el);
    window.visualViewport?.addEventListener('resize', place);
    window.visualViewport?.addEventListener('scroll', place);
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('focusin', outside);
    document.addEventListener('scroll', outside, true);
    return () => {
      observer.disconnect();
      window.visualViewport?.removeEventListener('resize', place);
      window.visualViewport?.removeEventListener('scroll', place);
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('scroll', outside, true);
    };
  }, [target, close, busy]);
  useLayoutEffect(() => {
    const el = panel.current!;
    const input = el.querySelector('input');
    const first = input || el.querySelector<HTMLElement>('[role=menuitem],button');
    first?.focus({ preventScroll: true });
    input?.select();
  }, [step]);
  async function run(
    action: 'new' | 'pin' | 'archive' | 'delete' | 'rename' | 'move',
    value?: string,
  ) {
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      if (action === 'new') {
        const created = await post<ProjectChat>('/chats', { projectId: item.id });
        close();
        navigate('/chat/' + created.id);
        return;
      }
      const deleted = action === 'delete';
      let next = item;
      if (deleted) await api(path, { method: 'DELETE' });
      else if (action === 'move')
        next = await post<ProjectChat>(path + '/move', { projectId: value });
      else
        next = await api<Item>(path, {
          method: 'PATCH',
          body: JSON.stringify(
            action === 'pin'
              ? { pinned: !chat?.pinned }
              : action === 'rename'
                ? { name: value }
                : { archived: !item.archived },
          ),
        });
      changed(next, deleted);
      dismiss();
      if (deleted) {
        notify(chat ? 'Chat deleted' : 'Project deleted');
        if (pathname === page || pathname === path + '/settings')
          navigate('/workspace', { replace: true });
      }
      if (action === 'move') notify('Chat moved');
      if (action === 'archive') notify(item.archived ? 'Restored' : 'Archived');
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  const actions = step === 'actions';
  return (
    <div
      ref={panel}
      className="history-panel"
      role={actions ? 'menu' : 'dialog'}
      aria-label={actions ? 'Options for ' + item.name : step + ' ' + kind}
      aria-busy={busy}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          if (!busy) dismiss();
        }
        if (!actions || !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
        e.preventDefault();
        const rows = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role=menuitem]'));
        const index = rows.indexOf(document.activeElement as HTMLElement);
        rows[
          e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? rows.length - 1
              : (index + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length
        ]?.focus();
      }}
    >
      {actions ? (
        <>
          {(pathname !== page || !writable) && (
            <Link role="menuitem" to={page} onClick={close}>
              <ArrowRight />
              Open {kind}
            </Link>
          )}
          {project && writable && !item.archived && (
            <button role="menuitem" onClick={() => void run('new')}>
              <SquarePen />
              New chat
            </button>
          )}
          {chat && writable && !chat.archived && (
            <button role="menuitem" onClick={() => void run('pin')}>
              {chat.pinned ? <PinOff /> : <Pin />}
              {chat.pinned ? 'Unpin chat' : 'Pin chat'}
            </button>
          )}
          {writable && (
            <button role="menuitem" onClick={() => setStep('rename')}>
              <Pencil />
              Rename {kind}
            </button>
          )}
          {chat && !chat.is_workspace && role === 'owner' && chat.owner_id === user.id && (
            <button role="menuitem" onClick={() => setStep('move')}>
              <FolderInput />
              Move to project
              <ChevronRight className="history-next" />
            </button>
          )}
          {project && writable && (
            <Link role="menuitem" to={page + '?view=settings'} onClick={close}>
              <Settings2 />
              Project settings
            </Link>
          )}
          {chat && !chat.is_workspace && (
            <Link role="menuitem" to={'/project/' + chat.project_id} onClick={close}>
              <Folder />
              Open project
            </Link>
          )}
          {writable && (
            <>
              <div className="history-rule" role="separator" />
              <button role="menuitem" onClick={() => void run('archive')}>
                {item.archived ? <ArchiveRestore /> : <Archive />}
                {item.archived ? 'Restore ' : 'Archive '}
                {kind}
              </button>
              {(role === 'owner' || chat?.owner_id === user.id) && (
                <button role="menuitem" className="remove-item" onClick={() => setStep('delete')}>
                  <Trash2 />
                  Delete {kind}
                </button>
              )}
            </>
          )}
        </>
      ) : step === 'move' ? (
        <>
          <strong>Move to project</strong>
          <p>
            {destinations.length
              ? 'Shared files stay here. Members of the new project can read this chat. Published links will be removed.'
              : 'Create another project you own to move this chat.'}
          </p>
          <div className="history-destinations">
            {destinations.map((p) => (
              <button key={p.id} onClick={() => void run('move', p.id)}>
                <Folder />
                {p.name}
              </button>
            ))}
          </div>
          <button onClick={dismiss}>Cancel</button>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void run(step, String(new FormData(e.currentTarget).get('name') || '').trim());
          }}
        >
          <strong>{step === 'delete' ? 'Delete ' + kind + '?' : 'Rename ' + kind}</strong>
          {step === 'rename' ? (
            <input
              aria-label={chat ? 'Chat name' : 'Project name'}
              required
              pattern=".*\S.*"
              name="name"
              maxLength={100}
              defaultValue={item.name}
            />
          ) : (
            <p>
              “{item.name}” {chat ? 'and its history and files' : 'and all its chats and files'}{' '}
              will be permanently deleted.
            </p>
          )}
          <div className="history-buttons">
            <button type="button" onClick={dismiss} disabled={busy}>
              Cancel
            </button>
            <button
              type="submit"
              className={step === 'delete' ? 'remove-item' : ''}
              disabled={busy}
            >
              {step === 'delete' ? 'Delete ' + kind : 'Save'}
            </button>
          </div>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
