import { api } from './api';
let client: typeof import('posthog-js').default | undefined;
let initialized = false;
export async function initializeTelemetry(userId: string) {
  if (initialized) return;
  initialized = true;
  const config = await api('/me/telemetry');
  if (config.posthog) {
    const { default: posthog } = await import('posthog-js');
    client = posthog;
    posthog.init(config.posthog, {
      api_host: config.host,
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
  }
  if (config.sentry) {
    const Sentry = await import('@sentry/react');
    Sentry.init({
      dsn: config.sentry,
      environment: import.meta.env.MODE,
      beforeSend(event) {
        delete event.request;
        event.user = { id: userId };
        return event;
      },
    });
    Sentry.setUser({ id: userId });
  }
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
