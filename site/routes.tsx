import { useEffect } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import {
  AccountLayout,
  AuthPage,
  BillingPage,
  DevicesPage,
  Overview,
  SettingsPage,
  UsagePage,
} from './account';
import { AdministrationPage } from './admin';
import { Download, Announcement, Home, Pricing, PublicLayout, Support } from './public';
import { Product } from './product';
import { Software } from './software';
import { AccountFrame } from './account-frame';
import { SessionProvider } from './session';

export const publicPages = [
  {
    path: '/',
    title: 'Runly — A studio for every idea',
    description: 'Chat with AI, preview your work and edit in one desktop studio.',
  },
  {
    path: '/product',
    title: 'Product — Runly',
    description: 'Explore Fieldwork, a landscape series made in Runly.',
  },
  {
    path: '/software',
    title: 'Software — Runly',
    description: 'Explore Composer, AI models, live previews and dedicated editors.',
  },
  {
    path: '/features',
    title: 'Software — Runly',
    description: 'Explore the tools in the Runly desktop app.',
  },
  {
    path: '/announcement',
    title: 'Introducing Runly for Windows',
    description: 'Explore the Runly desktop workspace for Windows.',
  },
  {
    path: '/pricing',
    title: 'Pricing — Runly',
    description: 'View available Runly plans and learn how credits and subscriptions work.',
  },
  {
    path: '/download',
    title: 'Download — Runly',
    description: 'Find Runly desktop releases, supported platforms and installation details.',
  },
  {
    path: '/support',
    title: 'Support — Runly',
    description: 'Get help with desktop installation, account settings, credits and billing.',
  },
] as const;

export const privatePaths = [
  '/login',
  '/register',
  '/account',
  '/account/usage',
  '/account/billing',
  '/account/devices',
  '/account/settings',
  '/usage',
  '/admin',
  '/help',
  '/signup',
];

function MissingPage() {
  return (
    <section className="page-shell public-content section">
      <h1>Page not found</h1>
      <p>This page may have moved.</p>
      <Link className="btn btn-primary" to="/">
        Back to Runly
      </Link>
    </section>
  );
}

function LocationEffects() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    document.title =
      publicPages.find((page) => page.path === pathname)?.title ??
      (pathname === '/login'
        ? 'Sign in — Runly'
        : pathname === '/register'
          ? 'Create account — Runly'
          : pathname.startsWith('/account')
            ? 'Your account — Runly'
            : 'Runly');
    const target = hash && document.getElementById(hash.slice(1));
    if (target) target.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
}

export function App() {
  return (
    <SessionProvider>
      <LocationEffects />
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<Home />} />
          <Route path="product" element={<Product />} />
          <Route path="software" element={<Software />} />
          <Route path="features" element={<Software />} />
          <Route path="announcement" element={<Announcement />} />
          <Route path="pricing" element={<Pricing />} />
          <Route path="download" element={<Download />} />
          <Route path="support" element={<Support />} />
          <Route path="*" element={<MissingPage />} />
        </Route>
        <Route element={<AccountFrame />}>
          <Route path="login" element={<AuthPage key="login" />} />
          <Route path="register" element={<AuthPage key="register" register />} />
        </Route>
        <Route path="account" element={<AccountLayout />}>
          <Route index element={<Overview />} />
          <Route path="usage" element={<UsagePage />} />
          <Route path="billing" element={<BillingPage />} />
          <Route path="devices" element={<DevicesPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="admin" element={<AdministrationPage />} />
          <Route path="*" element={<MissingPage />} />
        </Route>
        <Route path="/help" element={<Navigate to="/support" replace />} />
        <Route path="/signup" element={<Navigate to="/register" replace />} />
        <Route path="/usage" element={<Navigate to="/account/usage" replace />} />
        <Route path="/admin" element={<Navigate to="/account/admin" replace />} />
      </Routes>
    </SessionProvider>
  );
}
