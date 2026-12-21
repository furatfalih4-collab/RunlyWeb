export const templates = [
  {
    id: 'portfolio',
    name: 'Editorial portfolio',
    kind: 'app',
    description: 'A considered home for selected work',
    files: {
      'index.html': `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Form — Independent design</title>
    <style>
      *{box-sizing:border-box}
      body{margin:0;background:#e7e6e1;color:#262624;font:16px Arial,sans-serif}
      nav{padding:32px 6%;display:flex;justify-content:space-between;border-bottom:1px solid #bbb}
      nav a{color:inherit}
      main{padding:60px 6%}
      h1{font:500 clamp(48px,8vw,120px)/.98 Georgia,serif;letter-spacing:-.05em;margin:24px 0 48px;max-width:900px}
      .work{display:grid;grid-template-columns:1.4fr 1fr;gap:24px}
      .piece{background:#b5b8ac;min-height:280px;padding:32px;display:flex;flex-direction:column;justify-content:space-between}
      .piece:last-child{background:#c7b5a3}
      .piece h2{font:48px Georgia;font-weight:400}
      .meta{display:flex;justify-content:space-between}
      footer{padding:40px 6%}@media(max-width:600px){.work{grid-template-columns:1fr}}
    </style>
  </head>
  <body>
    <nav>
      <b>form.</b>
      <a href="mailto:hello@example.com">Get in touch</a>
    </nav>
    <main>
      <p>Independent design & art direction</p>
      <h1>A little less.<br>A little better.</h1>
      <div class="work">
        <article class="piece">
          <span>Selected work / 01</span>
          <h2>Objects with intention</h2>
          <div class="meta">
            <span>Brand & digital</span>
            <span>2026</span>
          </div>
        </article>
        <article class="piece">
          <span>Selected work / 02</span>
          <h2>Room to think</h2>
          <div class="meta">
            <span>Editorial</span>
            <span>2026</span>
          </div>
        </article>
      </div>
    </main>
    <footer>Replace this sample work with your own projects</footer>
  </body>
</html>`,
    },
  },
  {
    id: 'dashboard',
    name: 'Project tracker',
    kind: 'app',
    description: 'A small, editable board for your next release',
    files: {
      'index.html': `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Release board</title><style>*{box-sizing:border-box}body{margin:0;background:#151717;color:#ededed;font:16px system-ui}main{max-width:1040px;margin:auto;padding:48px 24px}h1{font-size:44px;font-weight:500}input,button{font:inherit;border:1px solid #444;border-radius:6px;padding:12px;background:#242727;color:#eee}form{display:flex;gap:8px}input{flex:1;min-width:0}.board{display:grid;grid-template-columns:repeat(3,1fr);gap:20px;margin-top:40px}section{background:#1d2020;padding:20px;border-radius:8px}h2{font-size:16px;font-weight:400;color:#aaa}article{padding:20px 0;border-top:1px solid #353838}article button{margin-top:16px;font-size:14px}@media(max-width:600px){.board{grid-template-columns:1fr}}</style></head><body><main><p>Workspace / Release</p><h1>One task at a time.</h1><form id="form"><input id="task" aria-label="Task name" placeholder="Add a task" required maxlength="200"><button>Add task</button></form><div class="board" id="board"></div></main><script>let tasks=[];try{tasks=JSON.parse(localStorage.getItem('release-tasks')||'[]')}catch{}function draw(){document.getElementById('board').replaceChildren(...['To do','In progress','Done'].map((label,status)=>{let section=document.createElement('section');let h=document.createElement('h2');h.textContent=label;section.append(h);tasks.forEach((task,i)=>{if(task.status!==status)return;let article=document.createElement('article');let text=document.createElement('div');text.textContent=task.name;let button=document.createElement('button');button.textContent=status===2?'Remove':'Move to '+['In progress','Done'][status];button.onclick=()=>{if(status===2)tasks.splice(i,1);else task.status++;save()};article.append(text,button);section.append(article)});return section}))}function save(){try{localStorage.setItem('release-tasks',JSON.stringify(tasks))}catch{}draw()}document.getElementById('form').onsubmit=e=>{e.preventDefault();let input=document.getElementById('task');tasks.push({name:input.value,status:0});input.value='';save()};draw();</script></body></html>`,
    },
  },
  {
    id: 'brief',
    name: 'Product brief',
    kind: 'document',
    description: 'Decisions, requirements, and a clear first release',
    files: {
      'brief.md':
        '# Product brief\n\n## The problem\n\nDescribe the problem in one sentence. Who experiences it, and what do they do today?\n\n## The first release\n\n- The one workflow that must work\n- The inputs it needs\n- What a useful result looks like\n\n## Constraints\n\nBudget, delivery date, and technical requirements.\n\n## Decisions\n\n| Decision | Reason | Date |\n| --- | --- | --- |\n\n## Acceptance checks\n\n- [ ] A new user can complete the core workflow\n- [ ] Errors explain how to recover\n- [ ] Saved work remains available after signing out\n',
    },
  },
  {
    id: 'automation',
    name: 'Folder organiser',
    kind: 'automation',
    description: 'A dry-run script for sorting files by extension',
    files: {
      'organise.mjs': `import { readdir, mkdir, rename } from 'node:fs/promises';\nimport { resolve, extname, join } from 'node:path';\nconst root = resolve(process.argv[2] || '.');\nconst apply = process.argv.includes('--apply');\nfor (const entry of await readdir(root, { withFileTypes: true })) {\n  if (!entry.isFile()) continue;\n  const group = extname(entry.name).slice(1) || 'no-extension';\n  const destination = join(root, group, entry.name);\n  console.log(entry.name + ' => ' + destination);\n  if (apply) {\n    await mkdir(join(root, group), { recursive: true });\n    const { lstat } = await import('node:fs/promises');\n    try { await lstat(destination); throw new Error('Destination already exists: ' + destination); } catch (e) { if (e.code !== 'ENOENT') throw e; }\n    await rename(join(root, entry.name), destination);\n  }\n}\nconsole.log(apply ? 'Finished' : 'Dry run. Review paths before using --apply.');\n`,
      'README.md':
        '# Folder organiser\n\nPreview changes with `node organise.mjs /path/to/folder`. After reviewing the list, add `--apply` to move files. Existing destination files are never overwritten.\n',
    },
  },
];
