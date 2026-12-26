import { ArrowLeft, ArrowRight, Check, ChevronDown, Copy, Lightbulb, Search } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { anchorOf, docGroups, docs, searchDocs, type Block, type Doc } from './docs-content';
import { AppShot } from './shots';
import { Words } from './ui';

/** **Bold** and [links](/path), which is all the docs need. */
function Rich({ children }: { children: string }) {
  return children.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/).map((part, i): ReactNode => {
    if (part.startsWith('**')) return <b key={i}>{part.slice(2, -2)}</b>;
    const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
    return link ? (
      <Link key={i} to={link[2]}>
        {link[1]}
      </Link>
    ) : (
      part
    );
  });
}
function Code({ children }: { children: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="doc-code">
      <pre tabIndex={0}>
        <code>{children}</code>
      </pre>
      <button
        type="button"
        aria-label={copied ? 'Copied' : 'Copy'}
        onClick={() =>
          void navigator.clipboard
            .writeText(children)
            .then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            })
            .catch(() => {})
        }
      >
        {copied ? <Check size={17} aria-hidden /> : <Copy size={17} aria-hidden />}
      </button>
    </div>
  );
}
function Part({ block }: { block: Block }) {
  if (typeof block === 'string')
    return (
      <p>
        <Rich>{block}</Rich>
      </p>
    );
  if ('code' in block) return <Code>{block.code}</Code>;
  if ('shot' in block)
    return (
      <figure>
        <AppShot name={block.shot} alt={block.alt} sizes="(max-width: 920px) 94vw, 720px" />
      </figure>
    );
  if ('tip' in block)
    return (
      <aside className="doc-tip">
        <Lightbulb size={20} aria-hidden />
        <p>
          <Rich>{block.tip}</Rich>
        </p>
      </aside>
    );
  const items = 'steps' in block ? block.steps : block.list;
  const List = 'steps' in block ? 'ol' : 'ul';
  return (
    <List className={'steps' in block ? 'doc-steps' : undefined}>
      {items.map((item) => (
        <li key={item}>
          <span>
            <Rich>{item}</Rich>
          </span>
        </li>
      ))}
    </List>
  );
}

/** An empty search still offers somewhere to go. */
export function NothingFound({ query, onTry }: { query: string; onTry: (query: string) => void }) {
  return (
    <div className="nothing-found">
      <Search size={34} strokeWidth={1.8} aria-hidden />
      <h2>Nothing for “{query.trim().slice(0, 40)}”</h2>
      <p>Try fewer or different words. These work well:</p>
      <div>
        {['credits', 'preview', 'link', 'layers', 'refund'].map((word) => (
          <button type="button" key={word} onClick={() => onTry(word)}>
            {word}
          </button>
        ))}
      </div>
      <Link to="/support#contact">Or ask us</Link>
    </div>
  );
}

export function DocResults({ query }: { query: string }) {
  const found = searchDocs(query);
  if (!found.length) return null;
  return (
    <ul className="doc-results">
      {found.map((entry) => (
        <li key={entry.path}>
          <Link to={entry.path}>
            <small>{entry.doc}</small>
            <strong>{entry.title}</strong>
            <span>{entry.text}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Contents() {
  const [query, setQuery] = useState('');
  const { key } = useLocation();
  // On small screens the list is folded away and closes after a choice.
  const [open, setOpen] = useState(false);
  useEffect(() => {
    setOpen(false);
    setQuery('');
  }, [key]);
  return (
    <aside className="doc-side">
      <div role="search" className="doc-search">
        <Search size={17} aria-hidden />
        <input
          type="search"
          aria-label="Search documentation"
          placeholder="Search docs"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      {query.trim() ? (
        (searchDocs(query).length && <DocResults query={query} />) || (
          <p role="status">Nothing found. Try fewer words.</p>
        )
      ) : (
        <>
          <button
            type="button"
            className="doc-fold"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            All guides <ChevronDown size={18} aria-hidden />
          </button>
          <nav aria-label="Documentation" data-open={open}>
            {docGroups.map((group) => (
              <div key={group.title}>
                <h2>{group.title}</h2>
                {group.docs.map((doc) => (
                  <NavLink key={doc.slug} to={'/docs/' + doc.slug}>
                    {doc.title}
                  </NavLink>
                ))}
              </div>
            ))}
          </nav>
        </>
      )}
    </aside>
  );
}

export function DocsHome() {
  const [query, setQuery] = useState('');
  return (
    <section className="help-page docs-home">
      <header className="panorama">
        <div className="page-shell">
          <h1>
            <Words text="Learn" quiet="Runly." />
          </h1>
          <div role="search" className="help-search">
            <Search size={21} aria-hidden />
            <input
              type="search"
              aria-label="Search documentation"
              placeholder="Search the docs"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
        </div>
      </header>
      <div className="page-shell docs-groups">
        {query.trim() ? (
          (searchDocs(query).length && <DocResults query={query} />) || (
            <NothingFound query={query} onTry={setQuery} />
          )
        ) : (
          <>
            <Link className="docs-start" to="/docs/first-project">
              <div>
                <h2>New here? Make something first.</h2>
                <p>Your first project, in three short parts.</p>
                <span>
                  Start <ArrowRight size={18} aria-hidden />
                </span>
              </div>
              <AppShot name="chat-image" night sizes="(max-width: 920px) 94vw, 640px" />
            </Link>
            {docGroups.map((group) => (
              <section key={group.title} data-reveal>
                <h2>{group.title}</h2>
                <ul>
                  {group.docs.map((doc) => (
                    <li key={doc.slug}>
                      <Link to={'/docs/' + doc.slug}>
                        <strong>{doc.title}</strong>
                        <span>{doc.intro}</span>
                        <ArrowRight size={18} aria-hidden />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </>
        )}
      </div>
    </section>
  );
}

export function DocPage({ doc }: { doc: Doc }) {
  const at = docs.indexOf(doc);
  const before = docs[at - 1];
  const after = docs[at + 1];
  return (
    <div className="doc-page page-shell">
      <Contents />
      <article>
        <header>
          <h1>{doc.title}</h1>
          <p>{doc.intro}</p>
        </header>
        {doc.sections.map((section) => (
          <section key={section.title} id={anchorOf(section.title)}>
            <h2>{section.title}</h2>
            {section.body.map((block, i) => (
              <Part key={i} block={block} />
            ))}
          </section>
        ))}
        <nav className="doc-next" aria-label="More guides">
          {before && (
            <Link to={'/docs/' + before.slug}>
              <small>
                <ArrowLeft size={15} aria-hidden /> Before
              </small>
              {before.title}
            </Link>
          )}
          {after && (
            <Link to={'/docs/' + after.slug}>
              <small>
                Next <ArrowRight size={15} aria-hidden />
              </small>
              {after.title}
            </Link>
          )}
        </nav>
        <p className="doc-help">
          Still stuck? <Link to="/support#contact">Ask us</Link>.
        </p>
      </article>
      <nav className="doc-toc" aria-label="On this page">
        <strong>On this page</strong>
        {doc.sections.map(({ title }) => (
          <Link key={title} to={'#' + anchorOf(title)}>
            {title}
          </Link>
        ))}
      </nav>
    </div>
  );
}
