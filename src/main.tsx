import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import './daisy.css';
import './styles.css';
import './design/components.css';
import { App } from './App';
import { initializeCrashReporting, reportClientError } from './telemetry';

// Confirmation links can return bearer tokens. Runly only accepts its HTTP-only server session.
if (location.pathname === '/login' && /(?:^#|&)access_token=/.test(location.hash))
  history.replaceState(history.state, '', location.pathname + location.search);
void initializeCrashReporting();
ReactDOM.createRoot(document.getElementById('root')!, {
  onUncaughtError: reportClientError,
  onCaughtError: reportClientError,
}).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
);
