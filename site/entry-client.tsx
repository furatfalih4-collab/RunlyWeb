import { createRoot, hydrateRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './routes';
import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import '@fontsource/instrument-serif/latin-400-italic.css';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing application root');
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
