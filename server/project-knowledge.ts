import { Router } from 'express';
import { z } from 'zod';
import { access } from './auth.js';
import { all, one, run } from './db.js';
import { knowledgeExtensions, knowledgeFileLimit } from '../shared/types.js';

const fileName = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .refine(
    (name) => !name.startsWith('.') && !/[/\\\u0000-\u001f\u007f]/.test(name),
    'Enter a valid file name',
  );
export const projectKnowledgeRouter = Router();
projectKnowledgeRouter.get('/projects/:id/knowledge', (req, res) => {
  const project = access(String(req.params.id), req.user.id);
  res
    .set('Cache-Control', 'private, no-store')
    .json(
      all(
        'SELECT name,bytes,updated_at FROM project_knowledge WHERE project_id=? ORDER BY name COLLATE NOCASE',
        project.id,
      ),
    );
});
projectKnowledgeRouter.get('/projects/:id/knowledge/download', (req, res) => {
  const project = access(String(req.params.id), req.user.id);
  const name = fileName.parse(req.query.name);
  const file = one(
    'SELECT content FROM project_knowledge WHERE project_id=? AND name=?',
    project.id,
    name,
  );
  if (!file) throw Object.assign(new Error('Knowledge file not found'), { status: 404 });
  res
    .set('Cache-Control', 'private, no-store')
    .attachment(name)
    .type('text/plain')
    .send(file.content);
});
projectKnowledgeRouter.post('/projects/:id/knowledge', (req, res) => {
  const project = access(String(req.params.id), req.user.id, true);
  if (project.archived)
    throw Object.assign(new Error('Restore this project before uploading files'), { status: 409 });
  const { name, content } = z
    .object({
      name: fileName.refine(
        (name) => knowledgeExtensions.some((ext) => name.toLowerCase().endsWith('.' + ext)),
        'Upload a supported text file',
      ),
      content: z
        .string()
        .max(knowledgeFileLimit)
        .refine((text) => !!text.trim() && !text.includes('\0'), 'Upload a nonempty text file'),
    })
    .parse(req.body);
  const bytes = Buffer.byteLength(content);
  if (one('SELECT 1 FROM project_knowledge WHERE project_id=? AND name=?', project.id, name))
    throw Object.assign(new Error('A knowledge file with that name already exists'), {
      status: 409,
    });
  const usage = one(
    'SELECT COUNT(*) count, COALESCE(SUM(bytes),0) bytes FROM project_knowledge WHERE project_id=?',
    project.id,
  )!;
  if (bytes > knowledgeFileLimit || usage.count >= 20 || usage.bytes + bytes > 1000000)
    throw Object.assign(
      new Error('Project knowledge is limited to 20 files, 200 KB each and 1 MB total'),
      { status: 413 },
    );
  const updated_at = Date.now();
  run(
    'INSERT INTO project_knowledge VALUES(?,?,?,?,?)',
    project.id,
    name,
    content,
    bytes,
    updated_at,
  );
  res.status(201).json({ name, bytes, updated_at });
});
projectKnowledgeRouter.delete('/projects/:id/knowledge', (req, res) => {
  const project = access(String(req.params.id), req.user.id, true);
  const name = fileName.parse(req.body?.name);
  run('DELETE FROM project_knowledge WHERE project_id=? AND name=?', project.id, name);
  res.json({ ok: true });
});
