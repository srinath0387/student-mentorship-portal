/**
 * Master subject catalog: reading a filled Excel workbook into catalog rows.
 * The browser sends each sheet as rows of cells; everything else (finding the header row,
 * matching column names, reading the class, checking each row) happens here, so the
 * preview and the real import follow the same rules.
 */
import { VALID_DEPARTMENT_NAMES } from './validation';

export const MASTER_SUBJECTS_DDL = `
  CREATE TABLE IF NOT EXISTS master_subjects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    semester_label VARCHAR(10) NOT NULL,
    subject_code VARCHAR(50) NOT NULL,
    subject_name VARCHAR(255) NOT NULL,
    short_name VARCHAR(50) DEFAULT '',
    subject_type VARCHAR(20) DEFAULT 'Theory',
    department VARCHAR(50) DEFAULT '',
    regulation VARCHAR(50) DEFAULT '',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
  )`;

export const MASTER_CLASSES = ['1-1', '1-2', '2-1', '2-2', '3-1', '3-2', '4-1', '4-2'];
export const MAX_IMPORT_ROWS = 1000;

type Field = 'class' | 'code' | 'title' | 'short' | 'type' | 'regulation' | 'department';

/** Column names people use, compared after lower-casing and dropping everything but letters and digits */
const HEADERS: Record<Field, string[]> = {
  class: ['class', 'semester', 'sem', 'yearsem', 'yearsemester', 'yearandsemester', 'semesterlabel', 'yrsem', 'classsem'],
  code: ['code', 'subjectcode', 'coursecode', 'subcode', 'papercode', 'subjcode'],
  title: ['title', 'subjecttitle', 'subjectname', 'coursetitle', 'coursename', 'subject', 'course', 'name', 'subname', 'nameofthesubject', 'nameofthecourse'],
  short: ['short', 'shortname', 'shortform', 'abbreviation', 'abbr', 'acronym', 'subjectshortname', 'shortcode'],
  type: ['type', 'subjecttype', 'coursetype', 'theorylab', 'theoryorlab', 'category', 'kind'],
  regulation: ['regulation', 'reg', 'regulations', 'scheme'],
  department: ['department', 'dept', 'branch', 'deptname'],
};

const key = (v: unknown) => String(v ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const text = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim();

function fieldOf(header: unknown): Field | null {
  const k = key(header);
  if (!k) return null;
  for (const f of Object.keys(HEADERS) as Field[]) if (HEADERS[f].includes(k)) return f;
  return null;
}

/** The first row (of the first 20) that names both a code and a title column */
export function findHeader(cells: unknown[][]): { row: number; cols: Partial<Record<Field, number>> } | null {
  for (let r = 0; r < Math.min(cells.length, 20); r++) {
    const cols: Partial<Record<Field, number>> = {};
    (cells[r] || []).forEach((h, c) => { const f = fieldOf(h); if (f && cols[f] === undefined) cols[f] = c; });
    if (cols.code !== undefined && cols.title !== undefined) return { row: r, cols };
  }
  return null;
}

const ROMAN: Record<string, number> = { i: 1, ii: 2, iii: 3, iv: 4 };
const num = (t: string) => (/^\d$/.test(t) ? Number(t) : ROMAN[t.toLowerCase()] ?? NaN);

/**
 * "1-1", "I-II", "2/1", "III B.Tech I Sem", "Sem 5", "5" → "1-1" … "4-2". Null when it can't be read.
 * A sheet named like a class ("3-1", "III-I") works too.
 */
export function readClass(v: unknown): string | null {
  const s = text(v);
  if (!s) return null;
  // Excel turns a typed "2-1" into a date shown as "2-Jan" (or "Jan-2"): January = sem 1, February = sem 2
  const asDate = s.match(/^0?([1-4])[-\s/]?(jan|feb)[a-z]*(?:[-\s/]\d{2,4})?$/i) || s.match(/^(jan|feb)[a-z]*[-\s/]0?([1-4])$/i);
  if (asDate) {
    const [y, mon] = /^\d/.test(asDate[1]) ? [asDate[1], asDate[2]] : [asDate[2], asDate[1]];
    return `${y}-${/^jan/i.test(mon) ? 1 : 2}`;
  }
  const pair = s.match(/\b(iv|iii|ii|i|[1-4])\s*(?:[-/_.,:]|\s|b\.?\s*tech|year|yr)+\s*(?:(?:sem(?:ester)?|b\.?\s*tech)\s*)?(ii|i|[12])\b/i);
  if (pair) {
    const y = num(pair[1]), m = num(pair[2]);
    if (y >= 1 && y <= 4 && (m === 1 || m === 2)) return `${y}-${m}`;
  }
  // A lone semester number: "5", "Sem 5", "Semester V" (a lone roman numeral needs the word "sem", since "III" alone may mean the year)
  const single = s.match(/^(?:sem(?:ester)?\s*)?([1-8])(?:\s*sem(?:ester)?)?$/i)
    || s.match(/^sem(?:ester)?\s*-?\s*(i{1,3}|iv|v|vi{1,3})$/i) || s.match(/^(i{1,3}|iv|v|vi{1,3})\s*sem(?:ester)?$/i);
  if (single) {
    const t = single[1].toLowerCase();
    const n = /^\d$/.test(t) ? Number(t) : ({ i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8 } as Record<string, number>)[t];
    if (n >= 1 && n <= 8) return `${Math.ceil(n / 2)}-${n % 2 === 1 ? 1 : 2}`;
  }
  return null;
}

/** Lab when the type says lab / practical / workshop, or (with no type given) the title does */
export function readType(type: unknown, title: string): 'Theory' | 'Lab' {
  const t = text(type);
  if (t) return /lab|practical|workshop|^p$/i.test(t) ? 'Lab' : 'Theory';
  return /\blab(oratory)?\b|\bworkshop\b/i.test(title) ? 'Lab' : 'Theory';
}

const DEPT_ALIASES: Record<string, string> = {
  ds: 'CSE (Data Science)', cseds: 'CSE (Data Science)', datascience: 'CSE (Data Science)', csedatascience: 'CSE (Data Science)',
  aiml: 'CSE (AI & ML)', cseaiml: 'CSE (AI & ML)', cseaiandml: 'CSE (AI & ML)',
  cs: 'CSE (CS)', csecs: 'CSE (CS)', cybersecurity: 'CSE (CS)', csecybersecurity: 'CSE (CS)',
  bs: 'CSE (BS)', csebs: 'CSE (BS)', mech: 'Mechanical',
};
/** A department name from the sheet, matched to the college's own list */
export function readDepartment(v: unknown): string | null {
  const k = key(v);
  if (!k) return null;
  return VALID_DEPARTMENT_NAMES.find(d => key(d) === k) || DEPT_ALIASES[k] || null;
}

export interface ImportSheet { name?: string; cells: unknown[][] }
export interface ImportDefaults { semester_label?: string; regulation?: string; department?: string }
export interface ImportRow {
  sheet: string; line: number;
  semester_label: string; subject_code: string; subject_name: string; short_name: string;
  subject_type: 'Theory' | 'Lab'; department: string; regulation: string;
}
export interface ImportProblem { sheet: string; line: number; code: string; title: string; problem: string }

/**
 * Turn the sheets into catalog rows.
 * `forceDept` — the caller's own department (HOD, coordinator, department admin): every row goes there.
 * Without it (super admin) each row's Department column is used, else the chosen default.
 */
export function readSubjectSheets(sheets: ImportSheet[], defaults: ImportDefaults, forceDept: string | null) {
  const rows: ImportRow[] = [];
  const problems: ImportProblem[] = [];
  const skippedSheets: string[] = [];
  const defClass = defaults.semester_label && MASTER_CLASSES.includes(defaults.semester_label) ? defaults.semester_label : null;
  const defReg = text(defaults.regulation).slice(0, 50);
  const defDept = forceDept || readDepartment(defaults.department) || null;
  let total = 0;

  for (const sh of (sheets || []).slice(0, 20)) {
    const name = text(sh?.name) || 'Sheet';
    const cells = Array.isArray(sh?.cells) ? sh.cells : [];
    const head = findHeader(cells);
    if (!head) { if (cells.some(r => Array.isArray(r) && r.some(c => text(c)))) skippedSheets.push(name); continue; }
    const sheetClass = readClass(name);
    const at = (r: unknown[], f: Field) => (head.cols[f] === undefined ? '' : text(r[head.cols[f]!]));

    for (let i = head.row + 1; i < cells.length; i++) {
      const r = Array.isArray(cells[i]) ? cells[i] : [];
      const code = at(r, 'code'), title = at(r, 'title');
      if (!code && !title) continue;                          // blank line or a note under the table
      if (++total > MAX_IMPORT_ROWS) break;
      const line = i + 1;
      const bad = (problem: string) => problems.push({ sheet: name, line, code, title, problem });
      if (!code) { bad('Subject code is empty.'); continue; }
      if (!title) { bad('Subject title is empty.'); continue; }
      if (code.length > 50) { bad('Subject code is longer than 50 characters.'); continue; }
      if (title.length > 255) { bad('Subject title is longer than 255 characters.'); continue; }

      const rawClass = at(r, 'class');
      const cls = rawClass ? readClass(rawClass) : (sheetClass || defClass);
      if (!cls) {
        bad(rawClass ? `Class "${rawClass}" is not one of 1-1 … 4-2.` : 'No class: add a Class column, name the sheet like "3-1", or choose a class for rows without one.');
        continue;
      }
      let dept = defDept;
      if (!forceDept) {
        const rawDept = at(r, 'department');
        if (rawDept) {
          dept = readDepartment(rawDept);
          if (!dept) { bad(`Department "${rawDept}" is not recognised.`); continue; }
        }
      }
      if (!dept) { bad('No department: add a Department column or choose one for rows without it.'); continue; }

      rows.push({
        sheet: name, line,
        semester_label: cls,
        subject_code: code,
        subject_name: title,
        short_name: at(r, 'short').slice(0, 50),
        subject_type: readType(r[head.cols.type ?? -1], title),
        department: dept,
        regulation: (at(r, 'regulation') || defReg).slice(0, 50),
      });
    }
    if (total > MAX_IMPORT_ROWS) break;
  }

  // The same subject twice in the file (same department, class and code): the later line wins
  const seen = new Map<string, number>();
  const unique: ImportRow[] = [];
  const dupes: ImportProblem[] = [];
  for (const row of rows) {
    const k = subjectKey(row);
    if (seen.has(k)) {
      const prev = unique[seen.get(k)!];
      dupes.push({ sheet: prev.sheet, line: prev.line, code: prev.subject_code, title: prev.subject_name, problem: `Listed again on line ${row.line}${row.sheet !== prev.sheet ? ` of ${row.sheet}` : ''}; that line is used.` });
      unique[seen.get(k)!] = row;
    } else { seen.set(k, unique.length); unique.push(row); }
  }
  return { rows: unique, problems, duplicates: dupes, skippedSheets, tooMany: total > MAX_IMPORT_ROWS };
}

/** One subject = department + class + code (code compared without case or spaces) */
export const subjectKey = (r: { department: string; semester_label: string; subject_code: string }) =>
  `${key(r.department)}|${r.semester_label}|${key(r.subject_code)}`;
