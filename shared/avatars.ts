export const avatars = [
  'orbit',
  'luna',
  'solar',
  'peak',
  'eclipse',
  'comet',
  'dawn',
  'nova',
  'evergreen',
] as const;
export type AvatarId = (typeof avatars)[number];
