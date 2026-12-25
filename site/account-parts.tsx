import type { ReactNode } from 'react';

export function initials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((item) => item[0]?.toUpperCase())
      .join('') || 'R'
  );
}

export function Heading({
  title,
  detail,
  children,
}: {
  title: string;
  detail?: string;
  children?: ReactNode;
}) {
  return (
    <div className="dash-heading">
      <div>
        <h1>{title}</h1>
        {detail && <p>{detail}</p>}
      </div>
      {children}
    </div>
  );
}

export function normalizeDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? String(value)
    : new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

export function saveFile(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Saves rows as a spreadsheet file. */
export function download(name: string, rows: Array<Array<string | number>>) {
  // A leading = + - or @ would run as a formula in a spreadsheet.
  const cell = (value: string | number) =>
    '"' +
    String(value)
      .replace(/^[=+\-@\t\r]/, "'$&")
      .replace(/"/g, '""') +
    '"';
  saveFile(name, rows.map((row) => row.map(cell).join(',')).join('\r\n'), 'text/csv');
}
