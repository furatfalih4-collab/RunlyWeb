import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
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
import { Download, Announcement, Home, Pricing, PublicLayout } from './public';
import { DocPage, DocsHome } from './docs';
import { docs } from './docs-content';
import { Support, WaitlistHelp } from './help';
import { Product } from './product';
import { Software } from './software';
import { AccountFrame } from './account-frame';
import { SessionProvider } from './session';
import { CookieNotice } from './cookie-notice';
import { BlogPage, posts, PostPage } from './blog';
import { NotFound } from './not-found';
import { PolicyPage } from './policies';
import { policies } from './policy-text';
import { WaitlistSettings } from './waitlist-settings';
import { WaitlistPage, WaitlistSplash } from './waitlist';
import { WaitlistDeskPage } from './waitlist-desk';
import { waitlistConfigured } from './waitlist-api';
import { WaitlistFrame } from './waitlist-frame';
import { useWaitlist, WaitlistProvider } from './waitlist-state';

const sitePages = [
  {
    path: '/',
    title: 'Runly — A studio for every idea',
    description: 'Chat with AI, preview your work and edit in one desktop studio.',
  },
  {
    path: '/product',
    title: 'Product — Runly',
    description: 'See how a chat, a preview and three editors share one project in Runly.',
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
    title: 'Help center — Runly',
    description: 'Get help with desktop installation, account settings, credits and billing.',
  },
  {
    path: '/docs',
    title: 'Documentation — Runly',
    description: 'Learn how to install Runly, create with AI and use its editors.',
  },
  ...docs.map(({ slug, title, intro }) => ({
    path: '/docs/' + slug,
    title: title + ' — Runly docs',
    description: intro,
  })),
];
const policyPages = policies.map(({ path, name, intro }) => ({
  path,
  title: name + ' — Runly',
  description: intro,
}));
/** Pages with static HTML. While a waitlist is set up they never describe the site behind it. */
export const publicPages = [
  ...(waitlistConfigured()
    ? sitePages.map(({ path }) => ({
        path,
        title: 'Join the waitlist — Runly',
        description: 'Get in line for Runly, one desktop studio for code, video and images.',
      }))
    : sitePages),
  ...policyPages,
  {
    path: '/blog',
    title: 'Blog — Runly',
    description: 'Notes from the people building Runly.',
  },
  ...posts.map(({ slug, title, intro }) => ({
    path: '/blog/' + slug,
    title: title + ' — Runly',
    description: intro,
  })),
];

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
  '/enter',
  '/settings',
  '/waitlist',
  '/waitlist/admin',
];

function LocationEffects() {
  const { pathname, hash, state } = useLocation();
  const stay = (state as { stay?: boolean } | null)?.stay === true;
  useEffect(() => {
    document.title =
      publicPages.find((page) => page.path === pathname)?.title ??
      (pathname === '/login'
        ? 'Sign in — Runly'
        : pathname === '/settings'
          ? 'Settings — Runly'
          : pathname === '/enter'
            ? 'Enter — Runly'
            : pathname === '/waitlist/admin'
              ? 'Waitlist — Runly'
              : pathname === '/register'
                ? 'Create account — Runly'
                : pathname.startsWith('/account')
                  ? 'Your account — Runly'
                  : privatePaths.includes(pathname)
                    ? 'Runly'
                    : 'Page not found — Runly');
    const target = hash && document.getElementById(hash.slice(1));
    if (target) target.scrollIntoView();
    // Pages that swap in place keep the reader where they are.
    else if (!stay) window.scrollTo(0, 0);
  }, [pathname, hash, stay]);
  return null;
}

function Site() {
  return (
    <SessionProvider>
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
          <Route path="docs" element={<DocsHome />} />
          {docs.map((doc) => (
            <Route key={doc.slug} path={'docs/' + doc.slug} element={<DocPage doc={doc} />} />
          ))}
          <Route path="*" element={<NotFound />} />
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
          <Route path="*" element={<NotFound />} />
        </Route>
        <Route path="/enter" element={<Navigate to="/" replace />} />
        <Route path="/waitlist" element={<Navigate to="/" replace />} />
        <Route path="/help" element={<Navigate to="/support" replace />} />
        <Route path="/signup" element={<Navigate to="/register" replace />} />
        <Route path="/usage" element={<Navigate to="/account/usage" replace />} />
        <Route path="/admin" element={<Navigate to="/account/admin" replace />} />
      </Routes>
    </SessionProvider>
  );
}

/** Policies, the blog and the waitlist's own settings are open to everyone. The rest of the site waits for the waitlist to say yes. */
function Doors() {
  const { status } = useWaitlist();
  const { pathname, search } = useLocation();
  // A real page waits behind the line. An address that never existed says so.
  const exists =
    publicPages.some((page) => page.path === pathname) ||
    privatePaths.some((path) => pathname === path || pathname.startsWith(path + '/'));
  const closed = (
    <Route
      path="*"
      element={
        exists ? (
          <Navigate to={'/' + search} replace />
        ) : (
          <WaitlistFrame>
            <NotFound />
          </WaitlistFrame>
        )
      }
    />
  );
  return (
    <Routes>
      {policies.map((policy) => (
        <Route key={policy.path} path={policy.path} element={<PolicyPage policy={policy} />} />
      ))}
      <Route path="/blog" element={<BlogPage />} />
      {posts.map((post) => (
        <Route key={post.slug} path={'/blog/' + post.slug} element={<PostPage post={post} />} />
      ))}
      <Route path="/settings" element={<WaitlistSettings />} />
      {status !== 'checking' && <Route path="/waitlist/admin" element={<WaitlistDeskPage />} />}
      {status === 'checking' ? (
        <Route path="*" element={<WaitlistSplash />} />
      ) : status === 'closed' ? (
        <>
          <Route element={<WaitlistPage />}>
            <Route index element={null} />
            <Route path="enter" element={null} />
          </Route>
          <Route path="/support" element={<WaitlistHelp />} />
          {closed}
        </>
      ) : (
        <Route path="*" element={<Site />} />
      )}
    </Routes>
  );
}

export function App() {
  return (
    <WaitlistProvider>
      <LocationEffects />
      <Doors />
      <CookieNotice />
    </WaitlistProvider>
  );
}
