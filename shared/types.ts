export type ProjectKind = 'app' | 'image' | 'video' | 'document' | 'automation';
export const projectIcons = ['folder', 'book', 'briefcase', 'code', 'compass', 'layers'] as const;
export type ProjectIconName = (typeof projectIcons)[number];
export type User = {
  desktopAccess?: true;
  avatar?: import('./avatars').AvatarId | null;
  id: string;
  name: string;
  email: string;
  role: string;
  credits: number;
  plan: string;
};
export type Project = {
  id: string;
  name: string;
  kind: ProjectKind;
  description: string;
  updated_at: number;
  created_at: number;
  archived: number;
  role?: string;
  icon?: ProjectIconName;
  instructions?: string;
  chat_count?: number;
  activity_at?: number;
};
export type ProjectChat = {
  project_role?: string;
  is_workspace?: number;
  id: string;
  project_id: string;
  owner_id: string;
  name: string;
  pinned: number;
  archived: number;
  updated_at: number;
};
export type ProjectKnowledge = { name: string; bytes: number; updated_at: number };
export const knowledgeExtensions = [
  'txt',
  'md',
  'csv',
  'tsv',
  'json',
  'yaml',
  'yml',
  'log',
  'xml',
  'html',
  'css',
  'js',
  'ts',
] as const;
export const knowledgeFileLimit = 200_000;
export type ProjectFile = { path: string; content: string; updated_at: number };
export type Message = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  created_at: number;
};
export type Job = {
  id: string;
  project_id: string;
  kind: string;
  status: string;
  prompt: string;
  error: string | null;
  result: string | null;
  created_at: number;
  updated_at: number;
};
export type ProviderStatus = {
  id: string;
  name: string;
  configured: boolean;
  capabilities: string[];
};
export type RunEvent = { id: number; type: string; payload: string; created_at: number };
