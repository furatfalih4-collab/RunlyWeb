export type ProjectKind = 'app' | 'image' | 'video' | 'document' | 'automation';
export type User = {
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
};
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
