/**
 * Import a filled Course Execution Plan workbook (the department template, or a copy someone rearranged a little).
 * Class details (faculty, section, strength, semester dates) always stay from the portal, and student names are
 * kept only when the student is in this subject's class list.
 */
import type { BriefRow, ExecPlan, ExpertRow, TeamRow, WeeklyRow } from './execPlan';
import { emptyBrief, emptyExpert, emptyTeam, emptyWeek, INITIAL_ROWS, EXPERT_FIELDS } from './execPlan';
import { Book, Grid, ImportMode, ImportPreview, cell, columnsOf, headerRowOf, isoDate, mergeInto, norm, rowOf, sheetOf } from '../../lib/excelImport';

export type ClassStudent = { roll_number?: string; name: string };

/** Never taken from a file: they describe this class, and an older file is usually another class's */
const CLASS_KEYS = new Set(['faculty_name', 'class_section', 'strength', 'sem_start', 'sem_end', 'submission_date', 'total', 'expert1', 'session1', 'expert2', 'session2']);
/** Filled from the file only when empty here — the portal knows the subject */
const SUBJECT_KEYS = new Set(['short_code', 'subject_title']);

export interface ExecImport {
  initial: Record<string, string>;
  brief: Partial<BriefRow>[];
  weekly: Partial<WeeklyRow>[];
  experts: Partial<ExpertRow>[];
  teams: Partial<TeamRow>[];
  found: number;   // sheets recognised
}

const BRIEF_COLS: [keyof BriefRow | 'subject', string | string[]][] = [
  ['subject', '^subject'], ['unit', '^unit'], ['heading', 'heading'], ['topics', 'detailedtopic'], ['cos', ['courseoutcome', '^co']],
  ['hours', 'hoursproposed'], ['classroom', 'classroom'], ['online', 'online'], ['tool', '^tool'], ['evidence', '^evidence'],
];
const WEEK_COLS: [keyof WeeklyRow, string | string[]][] = [
  ['week', '^week'], ['topic', ['unittopic', 'topic']], ['co', ['^competency', '^co']], ['method', 'classroommethod'], ['classroom', 'classroomhour'],
  ['online', 'online'], ['activity', 'activity'], ['tool', '^tool'], ['group_a', 'groupa'], ['group_b', 'groupb'], ['deliverable', 'deliverable'],
];
const TEAM_COLS: [keyof TeamRow, string | string[]][] = [
  ['week', '^week'], ['date', '^date'], ['duration', '^duration'], ['tool', '^tool'], ['s1', 'student1'], ['s2', 'student2'], ['s3', 'student3'],
  ['feature', '^feature'], ['objective', 'objective'], ['evidence', '^evidence'], ['feedback', 'feedback'],
];
const phrases = (cols: [string, string | string[]][]) => cols.flatMap(([, p]) => ([] as string[]).concat(p));
const fallbackCols = <K extends string>(cols: [K, unknown][]) => Object.fromEntries(cols.map(([k], i) => [k, i])) as Partial<Record<K, number>>;

function table<K extends string>(g: Grid | null, cols: [K, string | string[]][], content: K[]): Partial<Record<K, string>>[] {
  if (!g) return [];
  const h = headerRowOf(g, phrases(cols));
  const at = columnsOf(g[h >= 0 ? h : 0] || [], cols, h >= 0 ? {} : fallbackCols(cols));
  const out: Partial<Record<K, string>>[] = [];
  for (let r = (h >= 0 ? h : 0) + 1; r < g.length; r++) {
    const rec: Partial<Record<K, string>> = {};
    for (const [k] of cols) if (at[k] !== undefined) rec[k] = cell(g, r, at[k]!);
    if (content.some(k => rec[k])) out.push(rec);
  }
  return out;
}

export function readExecPlan(book: Book): ExecImport {
  let found = 0;
  // Initial Plan: labels in column A, answers in column B
  const initial: Record<string, string> = {};
  const ini = sheetOf(book, ['Initial Plan'], 1);
  if (ini && rowOf(ini, ['^facultyname', '^subjecttitle', '^briefsubjectvision']) >= 0) {
    found++;
    for (const r of INITIAL_ROWS) {
      if (CLASS_KEYS.has(r.key)) continue;
      const row = rowOf(ini, '^' + norm(r.label).slice(0, 22), 0, ini.length, r.row - 1);
      // a fallback row must still look like this field (someone may have inserted rows above it)
      if (row >= 0 && (norm(cell(ini, row, 0)).startsWith(norm(r.label).slice(0, 8)) || !cell(ini, row, 0))) initial[r.key] = cell(ini, row, 1);
    }
  }
  const briefG = sheetOf(book, ['Brief Plan'], 2);
  const brief = table(briefG, BRIEF_COLS, ['heading', 'topics', 'hours', 'classroom', 'online', 'tool', 'evidence']);
  const weekG = sheetOf(book, ['Weekly Plan'], 3);
  const weekly = table(weekG, WEEK_COLS, ['topic', 'co', 'method', 'classroom', 'online', 'activity', 'tool', 'group_a', 'group_b', 'deliverable']);
  // Industry Experts: field labels in column A, expert 1 in B, expert 2 in C
  const experts: Partial<ExpertRow>[] = [{}, {}];
  const ex = sheetOf(book, ['Industry Experts'], 4);
  if (ex && rowOf(ex, ['^industryexpertname', '^company']) >= 0) {
    found++;
    EXPERT_FIELDS.forEach((f, i) => {
      const row = rowOf(ex, '^' + norm(f.label).slice(0, 10), 0, ex.length, i + 1);
      if (row < 0) return;
      [1, 2].forEach((c, j) => {
        const v = cell(ex, row, c);
        (experts[j] as any)[f.key] = f.key === 'date' ? isoDate(v) : v;
      });
    });
  }
  const teams = table(sheetOf(book, ['Student Teams'], 5), TEAM_COLS, ['tool', 's1', 's2', 's3', 'feature', 'objective', 'evidence', 'feedback'])
    .map(t => ({ ...t, date: t.date ? isoDate(t.date) : '' }));
  found += [brief, weekly, teams].filter(x => x.length).length;
  return { initial, brief: brief.map(({ subject: _s, ...b }) => b), weekly, experts: experts.filter(e => Object.values(e).some(Boolean)), teams, found };
}

/** Keep only students of this class (by name or roll number), written as their portal name */
function classNames(cellText: string | undefined, cls: Map<string, string>, dropped: Set<string>): string {
  const parts = String(cellText || '').split(/[,;\n]+/).map(s => s.trim()).filter(Boolean);
  const kept: string[] = [];
  for (const p of parts) {
    const hit = cls.get(norm(p));
    if (hit) { if (!kept.includes(hit)) kept.push(hit); } else dropped.add(p);
  }
  return kept.join(', ');
}
const weekNo = (w: unknown, i: number) => Number(String(w ?? '').replace(/\D/g, '')) || i + 1;

export function previewExecImport(plan: ExecPlan, file: ExecImport, mode: ImportMode, students: ClassStudent[]): ImportPreview<ExecPlan> {
  const notes: string[] = [];
  const sections: { label: string; cells: number }[] = [];
  const cls = new Map<string, string>();
  students.forEach(s => { if (s.name) cls.set(norm(s.name), s.name); if (s.roll_number) cls.set(norm(s.roll_number), s.name || s.roll_number); });
  const dropped = new Set<string>();

  // Initial Plan
  let cells = 0;
  const initial = { ...plan.initial };
  for (const [k, v] of Object.entries(file.initial)) {
    if (!v || !(k in initial)) continue;
    const r = mergeInto(initial as any, { [k]: v }, SUBJECT_KEYS.has(k) ? 'empty' : mode);
    if (r.changed) { (initial as any)[k] = r.next[k]; cells += r.changed; }
  }
  sections.push({ label: 'Initial Plan', cells });

  // Brief Plan — unit by unit, in order
  cells = 0;
  const brief = [...plan.brief];
  file.brief.forEach((b, i) => {
    const r = mergeInto(brief[i] || emptyBrief(i + 1), b, mode);
    brief[i] = r.next; cells += r.changed;
  });
  sections.push({ label: 'Brief Plan', cells });

  // Weekly Plan — matched by week number
  cells = 0;
  const weekly = [...plan.weekly];
  file.weekly.forEach((w, i) => {
    const n = weekNo(w.week, i);
    const at = weekly.findIndex((x, j) => weekNo(x.week, j) === n);
    const idx = at >= 0 ? at : weekly.length;
    if (at < 0) weekly.push(emptyWeek(n));
    const src = { ...w, week: undefined, group_a: classNames(w.group_a, cls, dropped), group_b: classNames(w.group_b, cls, dropped) };
    const r = mergeInto(weekly[idx]!, src as any, mode);
    weekly[idx] = r.next; cells += r.changed;
  });
  sections.push({ label: 'Weekly Plan', cells });

  // Industry Experts
  cells = 0;
  const experts = [...plan.experts];
  file.experts.forEach((e, i) => { const r = mergeInto(experts[i] || emptyExpert(), e, mode); experts[i] = r.next; cells += r.changed; });
  sections.push({ label: 'Industry Experts', cells });

  // Student Teams — matched by week; a team is taken only with its students from this class
  cells = 0;
  const teams = [...plan.teams];
  file.teams.forEach((t, i) => {
    const n = weekNo(t.week, i);
    const at = teams.findIndex((x, j) => weekNo(x.week, j) === n);
    const idx = at >= 0 ? at : teams.length;
    if (at < 0) teams.push(emptyTeam(n));
    const src = { ...t, week: undefined, s1: classNames(t.s1, cls, dropped), s2: classNames(t.s2, cls, dropped), s3: classNames(t.s3, cls, dropped) };
    const r = mergeInto(teams[idx]!, src as any, mode);
    teams[idx] = r.next; cells += r.changed;
  });
  sections.push({ label: 'Student Teams', cells });

  if (dropped.size) {
    notes.push(students.length
      ? `${dropped.size} student name${dropped.size === 1 ? ' is' : 's are'} not in this class's list and ${dropped.size === 1 ? 'was' : 'were'} left out (${[...dropped].slice(0, 4).join(', ')}${dropped.size > 4 ? ', …' : ''}).`
      : 'This subject has no class list yet, so the student names in the file were left out.');
  }
  notes.push('Faculty name, class / section, strength, semester dates and submission date stay as the portal has them.');

  // Does the file belong to this subject?
  let warning: string | undefined;
  const fileSubj = file.initial.subject_title || ''; const fileCode = file.initial.short_code || '';
  const here = [plan.initial.subject_title, plan.initial.short_code].map(norm).filter(Boolean);
  const there = [fileSubj, fileCode].map(norm).filter(Boolean);
  if (here.length && there.length && !there.some(t => here.some(h => h === t || h.includes(t) || t.includes(h)))) {
    warning = `This file is for ${[fileSubj, fileCode && `(${fileCode})`].filter(Boolean).join(' ')}, but this plan is for ${plan.initial.subject_title || plan.initial.short_code}. Import only if that is what you mean.`;
  }
  return { next: { ...plan, initial, brief, weekly, experts, teams }, sections: sections.filter(s => s.cells), notes, warning };
}
