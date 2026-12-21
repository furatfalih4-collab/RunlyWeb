import { studioSkills } from './skills.js';
import { filesFor } from './files.js';
import { Router } from 'express';
import { z } from 'zod';
import { one, run, id, safePath } from './db.js';
import type { ToolDefinition } from './providers.js';
type Context = { scopedFiles?: boolean; userId: string; projectId: string; chatId: string };
type Plugin = {
  id: string;
  name: string;
  description: string;
  category: string;
  permission: string;
  tools: (ToolDefinition & { execute: (args: any, ctx: Context) => unknown })[];
};
const schema = (properties: Record<string, unknown>, required: string[] = []) => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false,
});
// Server-owned registry. New modules supply a manifest, JSON schema, and an authorized handler.
// User-supplied scripts and remote manifests are never evaluated.
export const plugins: Plugin[] = [
  ...studioSkills.map(([id,name,description])=>({id:'skill-'+id,name,description,category:'Skill',permission:'Guidance only · no additional access',tools:[]})),
  {
    id: 'project-search',
    name: 'Project search',
    category: 'Knowledge',
    description: 'Find passages in the files that belong to this project.',
    permission: 'Read project files',
    tools: [
      {
        name: 'search_project',
        description: 'Search text in current project files. Returns matching excerpts only.',
        parameters: schema({ query: { type: 'string' } }, ['query']),
        execute(args, ctx) {
          const q = z.string().min(1).max(200).parse(args.query);
          return filesFor(ctx.projectId, ctx.scopedFiles ? ctx.chatId : undefined)
            .list()
            .filter((f) => f.content.toLowerCase().includes(q.toLowerCase()))
            .slice(0, 12)
            .map((f) => {
              const at = f.content.toLowerCase().indexOf(q.toLowerCase());
              return { path: f.path, excerpt: f.content.slice(Math.max(0, at - 100), at + 900) };
            });
        },
      },
    ],
  },
  {
    id: 'data-inspector',
    name: 'Data inspector',
    category: 'Analysis',
    description: 'Read a CSV file and calculate numeric column summaries.',
    permission: 'Read project CSV files',
    tools: [
      {
        name: 'summarize_csv',
        description: 'Summarize CSV rows, columns, and numeric totals in a current project file.',
        parameters: schema({ path: { type: 'string' } }, ['path']),
        execute(args, ctx) {
          const path = safePath(z.string().parse(args.path));
          const f = filesFor(ctx.projectId, ctx.scopedFiles ? ctx.chatId : undefined).read(path);
          if (!f) throw new Error('File not found');
          const rows = parseCsv(f.content);
          const headers = rows.shift() || [];
          return {
            rows: rows.length,
            columns: headers.map((name, i) => {
              const values = rows.map((r) => r[i]).filter((v) => v?.trim());
              const numbers = values.map(Number);
              return {
                name,
                count: values.length,
                ...(numbers.length && numbers.every(Number.isFinite)
                  ? {
                      sum: numbers.reduce((a, b) => a + b, 0),
                      min: Math.min(...numbers),
                      max: Math.max(...numbers),
                    }
                  : {}),
              };
            }),
          };
        },
      },
    ],
  },
  {
    id: 'content-drafts',
    name: 'Content desk',
    category: 'Publishing',
    description:
      'Save social post drafts for review in Connect. Publishing always requires your approval.',
    permission: 'Create drafts; no publishing',
    tools: [
      {
        name: 'save_content_draft',
        description:
          'Save a social post draft for the user to review. Does not schedule or publish.',
        parameters: schema({ content: { type: 'string' } }, ['content']),
        execute(args, ctx) {
          const content = z.string().trim().min(1).max(10000).parse(args.content),
            draftId = id(),
            now = Date.now();
          run(
            'INSERT INTO social_posts(id,user_id,project_id,content,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?)',
            draftId,
            ctx.userId,
            ctx.projectId,
            content,
            'draft',
            now,
            now,
          );
          return { id: draftId, status: 'draft', reviewIn: 'Connect' };
        },
      },
    ],
  },
];
export function parseCsv(text: string) {
  const rows: string[][] = [];
  let row: string[] = [],
    cell = '',
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = !quoted;
    } else if (c === ',' && !quoted) {
      row.push(cell);
      cell = '';
    } else if (c === '\n' && !quoted) {
      row.push(cell.replace(/\r$/, ''));
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (quoted) throw new Error('CSV has an unclosed quoted field');
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}
function enabled(userId: string, selected?: string[]) {
  return plugins.filter(
    (p) =>
      (!selected || selected.includes(p.id)) &&
      one(
        'SELECT 1 FROM plugin_preferences WHERE user_id=? AND plugin_id=? AND enabled=1',
        userId,
        p.id,
      ),
  );
}
export function pluginInstructions(userId:string,selected?:string[]){
  const ids=new Set(enabled(userId,selected).map(p=>p.id));
  return studioSkills.filter(([id])=>ids.has('skill-'+id)).map(s=>s[3]).join('\n');
}
export function pluginTools(userId: string, selected?: string[]) {
  return enabled(userId, selected).flatMap((p) => p.tools.map(({ execute: _execute, ...t }) => t));
}
export async function executePlugin(
  name: string,
  args: unknown,
  ctx: Context,
  selected?: string[],
) {
  const tool = enabled(ctx.userId, selected)
    .flatMap((p) => p.tools)
    .find((t) => t.name === name);
  if (!tool) throw new Error('This tool is not enabled for the conversation');
  return tool.execute(args, ctx);
}
export const pluginRouter = Router();
pluginRouter.get('/plugins', (req, res) =>
  res.json(
    plugins.map(({ tools, ...p }) => ({
      ...p,
      tools: tools.map((t) => t.name),
      enabled: !!one(
        'SELECT 1 FROM plugin_preferences WHERE user_id=? AND plugin_id=? AND enabled=1',
        req.user.id,
        p.id,
      ),
    })),
  ),
);
pluginRouter.patch('/plugins/:id', (req, res) => {
  const p = plugins.find((p) => p.id === req.params.id);
  if (!p) throw Object.assign(new Error('Plugin not found'), { status: 404 });
  const b = z.object({ enabled: z.boolean() }).parse(req.body);
  run(
    'INSERT INTO plugin_preferences VALUES(?,?,?) ON CONFLICT(user_id,plugin_id) DO UPDATE SET enabled=excluded.enabled',
    req.user.id,
    p.id,
    Number(b.enabled),
  );
  res.json({ ok: true });
});
