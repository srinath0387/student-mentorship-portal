/**
 * Reading a filled department workbook back into the portal (Course Execution Plan, Comprehensive Profile).
 * The file is read in the browser and never uploaded. Fields are found by their label or column heading, so a
 * file where someone added a row or moved a column still reads; the template's position is the fallback.
 */

export type Grid = string[][];
export interface Book { sheets: { name: string; rows: Grid }[] }
export type ImportMode = 'empty' | 'replace';

export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

/** Letters and digits only, lower case: "Date Joined RGMCET\n(DD-MM-YYYY)" → "datejoinedrgmcetddmmyyyy" */
export const norm = (s: unknown) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const pad = (n: number) => String(n).padStart(2, '0');

/** Every sheet as rows of trimmed text; dates become dd-mm-yyyy, numbers plain digits */
export async function readBook(data: ArrayBuffer): Promise<Book> {
  const XLSX = await import('xlsx');
  const wb = XLSX.read(data, { type: 'array', cellDates: true, cellFormula: false, cellHTML: false });
  return {
    sheets: wb.SheetNames.map(name => {
      const ws = wb.Sheets[name]!;
      const rows: Grid = [];
      const ref = ws['!ref'];
      if (!ref) return { name, rows };
      const r = XLSX.utils.decode_range(ref);
      for (let R = 0; R <= Math.min(r.e.r, 999); R++) {
        const row: string[] = [];
        for (let C = 0; C <= Math.min(r.e.c, 59); C++) {
          const c: any = ws[XLSX.utils.encode_cell({ r: R, c: C })];
          let v = '';
          if (c) {
            if (c.v instanceof Date) v = `${pad(c.v.getDate())}-${pad(c.v.getMonth() + 1)}-${c.v.getFullYear()}`;
            else if (typeof c.v === 'number') v = String(Math.round(c.v * 1e6) / 1e6);
            else if (typeof c.v === 'boolean') v = c.v ? 'Yes' : 'No';
            else v = String(c.v ?? '');
          }
          row.push(v.replace(/\r\n?/g, '\n').trim());
        }
        rows.push(row);
      }
      return { name, rows };
    }),
  };
}

/** The sheet whose name matches one of these (exact first, then contains), else the sheet at `index` */
export function sheetOf(book: Book, names: string[], index?: number): Grid | null {
  const ns = names.map(norm);
  const s = book.sheets.find(x => ns.includes(norm(x.name))) || book.sheets.find(x => ns.some(n => norm(x.name).includes(n)));
  return s?.rows || (index !== undefined ? book.sheets[index]?.rows || null : null);
}

/** "^prefix" = the label starts with it, otherwise the label contains it */
const hits = (cell: string, phrase: string) => (phrase.startsWith('^') ? cell.startsWith(phrase.slice(1)) : !!phrase && cell.includes(phrase));
export const cell = (g: Grid, r: number, c: number) => g[r]?.[c] ?? '';

/** Row whose first-column label matches, within [from, to); falls back to `fallback` (0-based) when none matches */
export function rowOf(g: Grid, phrases: string | string[], from = 0, to = g.length, fallback = -1): number {
  const ps = ([] as string[]).concat(phrases);
  for (let r = from; r < Math.min(to, g.length); r++) {
    const a = norm(cell(g, r, 0));
    if (a && ps.some(p => hits(a, p))) return r;
  }
  return fallback;
}

/** Columns of a header row by heading text. Fields are matched in order and each column is used once. */
export function columnsOf<K extends string>(header: string[], fields: [K, string | string[]][], fallback: Partial<Record<K, number>> = {}): Partial<Record<K, number>> {
  const out: Partial<Record<K, number>> = {};
  const used = new Set<number>();
  const hs = header.map(norm);
  for (const [k, p] of fields) {
    const ps = ([] as string[]).concat(p);
    const i = hs.findIndex((h, j) => !used.has(j) && h && ps.some(x => hits(h, x)));
    if (i >= 0) { out[k] = i; used.add(i); } else if (fallback[k] !== undefined && !used.has(fallback[k]!)) { out[k] = fallback[k]; used.add(fallback[k]!); }
  }
  return out;
}

/** The header row of a table sheet: the one among the first rows where most headings match */
export function headerRowOf(g: Grid, phrases: string[], within = 8): number {
  let best = -1; let score = 0;
  for (let r = 0; r < Math.min(within, g.length); r++) {
    const hs = (g[r] || []).map(norm);
    const s = phrases.filter(p => hs.some(h => h && hits(h, p))).length;
    if (s > score) { best = r; score = s; }
  }
  return score >= 2 ? best : -1;
}

/** A date typed or stored any common way → yyyy-mm-dd ('' when it can't be read). Day comes first, as in India. */
export function isoDate(v: string): string {
  const t = String(v || '').trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t);
  if (m) return ok(+m[1]!, +m[2]!, +m[3]!);
  m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})$/.exec(t);
  if (m) return ok(m[3]!.length === 2 ? 2000 + +m[3]! : +m[3]!, +m[2]!, +m[1]!);
  m = /^(\d{1,2})\s*[- ]?\s*([a-z]{3})[a-z]*\.?\s*[-, ]?\s*(\d{4})$/i.exec(t);
  if (m) { const mo = MONTHS.indexOf(m[2]!.toLowerCase()) + 1; if (mo) return ok(+m[3]!, mo, +m[1]!); }
  return '';
}
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const ok = (y: number, mo: number, d: number) => {
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return y > 1950 && y < 2100 && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d ? `${y}-${pad(mo)}-${pad(d)}` : '';
};

export const blankText = (v: unknown) => !String(v ?? '').trim();

/**
 * Copy the file's values into a record: every cell when replacing, only the empty ones otherwise.
 * Cells the file leaves empty never clear what is on the page. Returns how many cells changed.
 */
export function mergeInto<T extends Record<string, any>>(target: T, source: Partial<Record<keyof T, string>>, mode: ImportMode): { next: T; changed: number } {
  let changed = 0;
  const next = { ...target };
  for (const [k, v] of Object.entries(source)) {
    const val = String(v ?? '').trim();
    if (!val) continue;
    const cur = String((target as any)[k] ?? '').trim();
    if (cur === val) continue;
    if (mode === 'replace' || !cur) { (next as any)[k] = val; changed++; }
  }
  return { next, changed };
}

/** Outcome of reading a file against what the page holds now, shown before anything is applied */
export interface ImportPreview<T> {
  next: T;
  sections: { label: string; cells: number }[];
  notes: string[];        // what was left out and why
  warning?: string;       // the file looks like it belongs to someone/something else
}
export const totalCells = (p: ImportPreview<unknown>) => p.sections.reduce((s, x) => s + x.cells, 0);
