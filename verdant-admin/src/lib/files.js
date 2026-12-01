/* CSV export, file download and password hashing helpers. */
import { todayISO } from './format';

export function toCSV(rows) {
  return rows.map(r => r.map(v => {
    let s = String(v ?? '');
    // Neutralise spreadsheet formula injection (=, +, -, @ at the start of user-supplied text).
    if (/^[=+\-@]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s;
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }).join(',')).join('\n');
}

export function download(name, text, type = 'text/csv;charset=utf-8') {
  const blob = new Blob([type.startsWith('text/csv') ? '﻿' + text : text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

export const exportCSV = (name, header, rows) => download(`verdant-vision-${name}-${todayISO()}.csv`, toCSV([header, ...rows]));

/** Salted SHA-256. Demo-grade only — production must authenticate on the server. */
export async function hashPassword(password, salt) {
  const data = new TextEncoder().encode(`${salt}:${password}`);
  const buf = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}
export const newSalt = () => [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join('');
