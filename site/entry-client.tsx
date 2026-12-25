import { createRoot, hydrateRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './routes';
import { provideWaitlist } from './waitlist-api';
import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing application root');
// `npm run dev:waitlist` only. The build drops this together with the sample it loads.
if (import.meta.env.MODE === 'waitlist-sample') {
  provideWaitlist((await import('../scripts/local-waitlist')).localWaitlist());
}
const app = (
  <BrowserRouter>
    <App />
  </BrowserRouter>
);
// Only hydrate markup produced for this exact public page. Private routes are
// always client rendered, including on hosts that use the fallback HTML.
const pathname = location.pathname.replace(/\/+$/, '') || '/';
if (root.dataset.prerendered === pathname) {
  hydrateRoot(root, app);
} else {
  createRoot(root).render(app);
}
