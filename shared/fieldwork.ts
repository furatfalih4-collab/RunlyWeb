export const demoHeadlineLimit = 72;
export const demoEditions = ['paper', 'ink'] as const;
export type DemoEdition = (typeof demoEditions)[number];
export const initialDemoHeadline = 'Objects made to last.';
const escape = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (character) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[character]!,
  );

export function renderDemoPage(title: string, edition: DemoEdition) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
  <title>Fieldwork Studio</title>
  <style>
    body { margin: 0; background: ${edition === 'paper' ? '#eeece5' : '#1e1e1c'}; color: ${edition === 'paper' ? '#242421' : '#efede5'}; font: 14px system-ui, sans-serif; }
    main { max-width: 960px; margin: auto; padding: clamp(20px, 5vw, 52px); }
    header { display: flex; justify-content: space-between; align-items: center; gap: 16px; border-bottom: 1px solid currentColor; padding-bottom: 16px; }
    header strong { letter-spacing: -.04em; font-size: 22px; }
    small { font-size: 10px; }
    h1 { max-width: 14ch; font-size: clamp(36px, 8vw, 76px); font-weight: 450; line-height: 1; letter-spacing: -.07em; margin: 48px 0 20px; overflow-wrap: anywhere; }
    p { max-width: 30ch; line-height: 1.65; margin: 0 0 28px; }
    details { border-top: 1px solid currentColor; padding: 18px 0 0; }
    summary { cursor: pointer; width: fit-content; }
    details p { margin-top: 14px; }
  </style>
</head>
<body>
  <main>
    <header><strong>Fieldwork.</strong><small>Independent design studio</small></header>
    <h1>${escape(title)}</h1>
    <p>Small-batch furniture and objects made from responsibly sourced timber.</p>
    <details><summary>About the collection</summary><p>Three pieces in solid ash, finished by hand in our workshop.</p></details>
  </main>
</body>
</html>`;
}
