export const policyVersion = '2026-12-12';
export const providers = { google: 'Google', apple: 'Apple', github: 'GitHub' } as const;
export type SocialProvider = keyof typeof providers;
export const preferenceCookie = 'runly_preferences_v1';
