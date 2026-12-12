import { preference } from './consent';
import { api } from './api';
import { errorDataCollection } from '../shared/error-reporting';
type LaunchConfig = { sentry: string | null; sentryEnvironment: string; welcomeAvailable: boolean };
let launchConfig: Promise<LaunchConfig> | undefined;
export function getLaunchConfig() {
  return (launchConfig ??= api<LaunchConfig>('/public/launch-config').catch((error) => {
    launchConfig = undefined;
    throw error;
  }));
}

let crashReporting: Promise<typeof import('@sentry/react') | undefined> | undefined;
export function initializeCrashReporting() {
  if (preference() !== 'optional') return Promise.resolve(undefined);
  return (crashReporting ??= getLaunchConfig()
    .then(async (config) => {
      if (!config.sentry || preference() !== 'optional') return;
      const Sentry = await import('@sentry/react');
      Sentry.init({
        dsn: config.sentry,
        environment: config.sentryEnvironment,
        dataCollection: errorDataCollection,
        beforeSend(event) {
          if (preference() !== 'optional') return null;
          delete event.request;
          return event;
        },
        beforeBreadcrumb(crumb) {
          if (
            crumb.type === 'http' ||
            crumb.category === 'navigation' ||
            crumb.category === 'console'
          )
            return null;
          return crumb;
        },
      });
      return Sentry;
    })
    .catch(() => {
      crashReporting = undefined;
      return undefined;
    }));
}

export function reportClientError(error: unknown) {
  void initializeCrashReporting().then((client) => {
    if (client) client.captureException(error);
    else console.error(error);
  });
}

export function identifyCrashReports(userId: string | undefined) {
  return initializeCrashReporting().then((client) =>
    client?.setUser(userId ? { id: userId } : null),
  );
}

let client: typeof import('posthog-js').default | undefined;
let analytics: Promise<void> | undefined;
export function initializeTelemetry(userId: string) {
  if (preference() !== 'optional') return Promise.resolve();
  return (analytics ??= api('/me/telemetry')
    .then(async (config) => {
      if (!config.posthog) return;
      const { default: posthog } = await import('posthog-js');
      if (preference() !== 'optional') return;
      client = posthog;
      posthog.init(config.posthog, {
        api_host: config.host,
        persistence: 'memory',
        disable_persistence: true,
        before_send: (event) => (preference() === 'optional' ? event : null),
        autocapture: false,
        capture_pageview: false,
        capture_pageleave: false,
        person_profiles: 'identified_only',
        disable_session_recording: !config.replay,
        session_recording: {
          maskAllInputs: true,
          maskTextSelector: '*',
          blockSelector:
            '.code-editor,.markdown,.activity-detail,.activity-changes,.conversation-scroll',
          recordCrossOriginIframes: false,
        },
        loaded: (p) => {
          p.identify(userId);
          p.capture('workspace_opened');
        },
      });
    })
    .catch((error) => {
      analytics = undefined;
      throw error;
    }));
}
export function clearTelemetryIdentity() {
  client?.reset();
  void identifyCrashReports(undefined);
}
export function recordPage(path: string) {
  client?.capture('$pageview', {
    $current_url: location.origin + path.replace(/[0-9a-f-]{36}/g, ':id'),
  });
}
export function setReplay(enabled: boolean) {
  if (enabled) client?.startSessionRecording();
  else client?.stopSessionRecording();
}

window.addEventListener('runly:consent', () => {
  if (preference() === 'optional') {
    void initializeCrashReporting();
    return;
  }
  client?.stopSessionRecording();
  client?.opt_out_capturing();
  client = undefined;
  analytics = undefined;
  void crashReporting?.then((s) => s?.close());
  crashReporting = undefined;
});
