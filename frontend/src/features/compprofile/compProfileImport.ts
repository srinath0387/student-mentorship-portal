/**
 * Import a filled Faculty Comprehensive Profile workbook (the department template, or a lightly rearranged copy).
 * Entries are matched by what identifies them (an FDP by its title, a mentee by roll number, a connection by the
 * person), so a file never mixes into a different entry. Name and email stay as the portal has them.
 */
import type { CompProfile, Connection, Creative, Mentee, Paper, Patent, Semester } from './compProfile';
import { ATT_KEYS, CONN_ROWS, CREATIVE_KEYS, MENTEE_KEYS, ORG_KEYS, PAPER_KEYS, PATENT_KEYS, PROFILE_ROWS, RATINGS } from './compProfile';
import { Book, Grid, ImportMode, ImportPreview, cell, columnsOf, headerRowOf, mergeInto, norm, rowOf, sheetOf } from '../../lib/excelImport';

type Rec = Record<string, string>;
const blankOf = (keys: readonly string[]): Rec => Object.fromEntries(keys.map(k => [k, '']));

export interface ProfileImport {
  profile: Rec;
  teaching: { key: string; label: string; rec: Rec }[];
  fdp: { attended: Rec[]; organised: Rec[] }; training: { attended: Rec[]; organised: Rec[] }; workshops: { attended: Rec[]; organised: Rec[] };
  mentees: Rec[];
  top: { student: string; year: string; ratings: string[] }[];
  papers: Rec[]; patents: Rec[];
  alumni: Rec[]; industry: Rec[];
  creative: Rec[];
}

/** Values found by row label: field → row, read from the given columns */
function byRows(g: Grid, fields: [string, string | string[], number][], from = 0, to = g.length): Map<string, number> {
  const m = new Map<string, number>();
  for (const [k, p, fb] of fields) {
    const r = rowOf(g, p, from, to, -1);
    if (r >= 0) m.set(k, r);
    else if (fb >= from && fb < to && !cell(g, fb, 0)) m.set(k, fb);   // the template row, only if its label was cleared
  }
  return m;
}
/** One record per column (B, C, …) from labelled rows; columns with nothing in them are skipped */
function columnsAsRecords(g: Grid, rows: Map<string, number>, firstCol = 1, maxCols = 12): Rec[] {
  const out: Rec[] = [];
  for (let c = firstCol; c < firstCol + maxCols; c++) {
    const rec: Rec = {};
    rows.forEach((r, k) => { rec[k] = cell(g, r, c); });
    if (Object.values(rec).some(Boolean)) out.push(rec);
  }
  return out;
}
const semKey = (s: string) => { const m = /(20\d{2})\s*[-–/]\s*\d{2,4}[\s\S]*?\b(II|I)\b\s*sem/i.exec(s); return m ? `${m[1]}-${m[2]!.toUpperCase()}` : ''; };

const ATT: [string, string | string[]][] = [['title', '^title'], ['organiser', '^organisedby'], ['objectives', '^objective'], ['tech', '^technolog'], ['days', '^duration'],
  ['dates', '^date'], ['govt', 'governmentagency'], ['industry', 'sponsoredbyanyindustry'], ['college', 'participationissponsored'], ['college_ways', '^ifyes']];
const ORG: [string, string | string[]][] = [['title', '^title'], ['collaboration', ['^anycollo', '^anycolla', 'collaboration']], ['objectives', '^objective'], ['tech', '^technolog'],
  ['days', '^duration'], ['dates', '^date'], ['sponsor_type', '^sponsoringagency'], ['agency', '^agencyname'], ['sponsorship_kind', '^whatkindofsponsorship']];
const CONN: Record<string, string | string[]> = {
  org: 'namelocation', type: '^typeofindustry', person: '^nameofthe', designation: '^designation', role: '^role', expertise: '^expertise',
  linkedin: '^linkedin', domain: '^domain', collaboration: 'kindofcollaboration', outcomes: '^anyoutcome', w_mentees: 'helpyourmentees',
  w_teaching: 'classroomteaching', w_internships: 'helpyourivyear', w_visits: 'industryvisit',
};

function programme(g: Grid | null) {
  if (!g || rowOf(g, '^title') < 0) return { attended: [], organised: [] };
  // the "… Organised" heading splits the sheet (not the "Organised by" row of the attended block)
  let split = g.findIndex((r, i) => i > 0 && /organi[sz]ed/.test(norm(r[0])) && !/^organi[sz]edby/.test(norm(r[0])));
  if (split < 0) split = g.length;
  return {
    attended: columnsAsRecords(g, byRows(g, ATT.map(([k, p]) => [k, p, -1]), 1, split), 1, 6),
    organised: split < g.length ? columnsAsRecords(g, byRows(g, ORG.map(([k, p]) => [k, p, -1]), split + 1), 1, 6) : [],
  };
}

export function readProfile(book: Book): ProfileImport {
  const out: ProfileImport = {
    profile: {}, teaching: [], fdp: { attended: [], organised: [] }, training: { attended: [], organised: [] }, workshops: { attended: [], organised: [] },
    mentees: [], top: [], papers: [], patents: [], alumni: [], industry: [], creative: [],
  };
  // Faculty Profile
  const fp = sheetOf(book, ['Faculty Profile'], 1);
  if (fp && rowOf(fp, ['^fullname', '^designation']) >= 0) {
    PROFILE_ROWS.forEach(([k, label], i) => {
      const r = rowOf(fp, '^' + norm(label).slice(0, 22), 0, fp.length, -1);
      const at = r >= 0 ? r : !cell(fp, i + 1, 0) ? i + 1 : -1;
      if (at >= 0) out.profile[k] = cell(fp, at, 1);
    });
  }
  // Teaching History — one column per semester, matched to the page's semesters by "AY 2025-26 II Semester"
  const th = sheetOf(book, ['Teaching History'], 2);
  if (th) {
    const head = th.slice(0, 5).findIndex(r => r.filter(x => semKey(x)).length >= 1);
    if (head >= 0) {
      const rows = byRows(th, [['regulation', '^regulation', 2], ['btech', '^btech', 3], ['mtech', '^mtech', 4], ['mca', '^mca', 5],
        ['course', '^coursetitle', 6], ['tool', '^anyindustrytool', 7], ['expert_used', '^didyouincludeany', 8], ['expert_mode', '^ifyeswhatway', 9],
        ['expert_name', '^nameoftheindustryexpert', 10], ['expert_designation', '^designationintheindustry', 11], ['expert_company', '^nameandlocation', 12],
        ['econtent', '^didyoudevelopany', 13], ['econtent_kind', '^ifyeswhatkind', 14], ['econtent_url', '^urlfor', 15]], head + 1);
      th[head]!.forEach((h, c) => {
        const key = semKey(h);
        if (!key || c === 0) return;
        const rec: Rec = {};
        rows.forEach((r, k) => { rec[k] = cell(th, r, c); });
        rec.programme = rec.mtech ? 'M.Tech.' : rec.mca ? 'MCA' : rec.btech ? 'B.Tech.' : '';
        delete rec.btech; delete rec.mtech; delete rec.mca;
        if (Object.values(rec).some(Boolean)) out.teaching.push({ key, label: h.replace(/\s+/g, ' '), rec });
      });
    }
  }
  out.fdp = programme(sheetOf(book, ['FDPs', 'FDP'], 3));
  out.training = programme(sheetOf(book, ['Training Programs', 'Training'], 4));
  out.workshops = programme(sheetOf(book, ['Workshops'], 5));
  // Mentee Details — a table under a "Regd No" heading
  const md = sheetOf(book, ['Mentee Details'], 6);
  if (md) {
    const cols: [string, string][] = [['roll', '^regd'], ['name', '^name'], ['linkedin', '^linked'], ['github', '^github'], ['leetcode', '^leetcode'],
      ['hackerrank', '^hackerrank'], ['codechef', '^codechef'], ['codeforces', '^codeforce'], ['website', 'website']];
    const h = headerRowOf(md, cols.map(c => c[1]));
    if (h >= 0) {
      const at = columnsOf(md[h]!, cols);
      for (let r = h + 1; r < md.length; r++) {
        const rec: Rec = {};
        cols.forEach(([k]) => { if (at[k] !== undefined) rec[k] = cell(md, r, at[k]!); });
        if (rec.roll) out.mentees.push(rec);
      }
    }
  }
  // Top 5 Mentees — student under the II / III / IV year column, then nine ratings
  const tm = sheetOf(book, ['Top 5 Mentees', 'Top Mentees'], 7);
  if (tm) {
    const cols: [string, string][] = [['II', '^iiyear'], ['III', '^iiiyear'], ['IV', '^ivyear'], ...RATINGS.map((r, i) => [`r${i}`, '^' + norm(r).slice(0, 24)] as [string, string])];
    const h = headerRowOf(tm, cols.map(c => c[1]));
    if (h >= 0) {
      const at = columnsOf(tm[h]!, cols);
      for (let r = h + 1; r < tm.length; r++) {
        const year = (['II', 'III', 'IV'] as const).find(y => at[y] !== undefined && cell(tm, r, at[y]!));
        if (!year) continue;
        out.top.push({ student: cell(tm, r, at[year]!), year, ratings: RATINGS.map((_, i) => (at[`r${i}`] !== undefined ? cell(tm, r, at[`r${i}`]!) : '')) });
      }
    }
  }
  // Publications and IP — papers, then patents under their own heading
  const pub = sheetOf(book, ['Publications and IP', 'Publications'], 8);
  if (pub) {
    const pr = rowOf(pub, 'paper', 0, pub.length, 0);
    const tr = rowOf(pub, 'patent', pr + 1, pub.length, -1);
    const read = (h: number, end: number, cols: [string, string][]) => {
      const at = columnsOf(pub[h] || [], cols);
      const list: Rec[] = [];
      for (let r = h + 1; r < end; r++) {
        const rec: Rec = { ay: (/(20\d{2}\s*[-–]\s*\d{2,4})/.exec(cell(pub, r, 0))?.[1] || '').replace(/\s/g, '').replace('–', '-') };
        cols.forEach(([k]) => { if (at[k] !== undefined) rec[k] = cell(pub, r, at[k]!); });
        if (rec.title) list.push(rec);
      }
      return list;
    };
    out.papers = read(pr, tr >= 0 ? tr : pub.length, [['title', '^title'], ['indexing', '^indexing'], ['publisher', '^publishing'], ['citations', '^citation'], ['quartile', '^quartile'], ['product', '^canthis'], ['plan', '^ifyes']]);
    if (tr >= 0) out.patents = read(tr, pub.length, [['title', '^title'], ['type', '^type'], ['year', ['^publishingyear', 'year'] as any], ['publisher', '^publishing'], ['citations', '^citation'], ['product', '^canthis'], ['plan', '^ifyes']]);
  }
  // Alumni / Industry connections — one connection per column
  const conn = (g: Grid | null) => (g ? columnsAsRecords(g, byRows(g, CONN_ROWS.map(([k], i) => [k, CONN[k]!, i + 1]), 1), 1, 12) : []);
  out.alumni = conn(sheetOf(book, ['Alumni Connections'], 9));
  out.industry = conn(sheetOf(book, ['Industry Connections'], 10));
  // Creative Assignments
  const ca = sheetOf(book, ['Creative Assignments', 'Creative'], 11);
  if (ca) {
    const cols: [string, string][] = [['m1', 'menteename1'], ['m2', 'menteename2'], ['m3', 'menteename3'], ['problem', 'problemstatement'], ['idea', 'innovative'], ['why', '^whyit']];
    const h = headerRowOf(ca, cols.map(c => c[1]));
    if (h >= 0) {
      const at = columnsOf(ca[h]!, cols);
      for (let r = h + 1; r < ca.length; r++) {
        const rec: Rec = {};
        cols.forEach(([k]) => { if (at[k] !== undefined) rec[k] = cell(ca, r, at[k]!); });
        if (rec.problem || rec.idea || rec.why) out.creative.push(rec);
      }
    }
  }
  return out;
}

/**
 * Merge entries into a list: an entry the page already has (same identity) gets its cells filled or replaced;
 * a new entry goes into the first empty slot, or at the end while there is room.
 */
function mergeList<T extends Rec>(list: T[], items: Rec[], id: (x: Rec) => string, make: () => T, mode: ImportMode, max: number): { list: T[]; changed: number; noRoom: number } {
  const out = [...list]; let changed = 0; let noRoom = 0;
  for (const it of items) {
    const key = norm(id(it));
    if (!key) continue;
    let i = out.findIndex(x => norm(id(x)) === key);
    if (i < 0) i = out.findIndex(x => !Object.values(x).some(v => String(v ?? '').trim()));
    if (i < 0) { if (out.length >= max) { noRoom++; continue; } out.push(make()); i = out.length - 1; }
    const r = mergeInto(out[i]!, it as Partial<Record<keyof T, string>>, mode);
    out[i] = r.next; changed += r.changed;
  }
  return { list: out, changed, noRoom };
}

export function previewProfileImport(p: CompProfile, f: ProfileImport, mode: ImportMode): ImportPreview<CompProfile> {
  const sections: { label: string; cells: number }[] = [];
  const notes: string[] = [];
  let noRoom = 0;
  const add = (label: string, cells: number) => sections.push({ label, cells });

  // Faculty Profile — name and email stay as the portal has them
  const prof = { ...p.profile };
  let cells = 0;
  for (const [k, v] of Object.entries(f.profile)) {
    const r = mergeInto(prof as Rec, { [k]: v }, k === 'full_name' || k === 'email' ? 'empty' : mode);
    if (r.changed) { (prof as Rec)[k] = r.next[k]!; cells += r.changed; }
  }
  add('Faculty Profile', cells);

  // Teaching History
  cells = 0; let older = 0;
  const teaching = p.teaching.map(t => ({ ...t }));
  for (const t of f.teaching) {
    const i = teaching.findIndex(x => semKey(x.label) === t.key);
    if (i < 0) { older++; continue; }
    const r = mergeInto(teaching[i]! as Rec, t.rec, mode);
    teaching[i] = r.next as Semester; cells += r.changed;
  }
  add('Teaching History', cells);
  if (older) notes.push(`${older} semester column${older === 1 ? ' is' : 's are'} older than the eight semesters on this page and ${older === 1 ? 'was' : 'were'} left out.`);

  // FDPs, Training Programs, Workshops — matched by title, six of each
  const prog = (cur: CompProfile['fdp'], file: ProfileImport['fdp'], label: string) => {
    const a = mergeList(cur.attended as any, file.attended, x => x.title || '', () => blankOf(ATT_KEYS), mode, 6);
    const o = mergeList(cur.organised as any, file.organised, x => x.title || '', () => blankOf(ORG_KEYS), mode, 6);
    add(label, a.changed + o.changed); noRoom += a.noRoom + o.noRoom;
    return { attended: a.list, organised: o.list } as CompProfile['fdp'];
  };
  const fdp = prog(p.fdp, f.fdp, 'FDPs');
  const training = prog(p.training, f.training, 'Training Programs');
  const workshops = prog(p.workshops, f.workshops, 'Workshops');

  // Mentees — the portal's mentor list decides who they are; the file adds their profile links
  cells = 0; let notMine = 0;
  let mentees = p.mentees.map(m => ({ ...m }));
  if (!mentees.length) {
    const r = mergeList([] as Mentee[] as any, f.mentees, x => x.roll || '', () => blankOf(MENTEE_KEYS), mode, 500);
    mentees = r.list as Mentee[]; cells = r.changed;
  } else {
    for (const m of f.mentees) {
      const i = mentees.findIndex(x => norm(x.roll) === norm(m.roll));
      if (i < 0) { notMine++; continue; }
      const { roll: _r, name: _n, ...links } = m;
      const r = mergeInto(mentees[i]! as Rec, links, mode);
      mentees[i] = r.next as Mentee; cells += r.changed;
    }
  }
  add('Mentee Details', cells);
  if (notMine) notes.push(`${notMine} mentee${notMine === 1 ? ' in the file is' : 's in the file are'} not your mentee${notMine === 1 ? '' : 's'} in the portal and ${notMine === 1 ? 'was' : 'were'} left out.`);

  // Top 5 Mentees — only students on the mentee list, written the way the page lists them
  cells = 0; let topOut = 0;
  const top = p.top_mentees.map(t => ({ ...t, ratings: [...t.ratings] }));
  for (const t of f.top) {
    const m = mentees.find(x => norm(t.student).includes(norm(x.roll)) && norm(x.roll)) || mentees.find(x => norm(x.name) && norm(t.student) === norm(x.name));
    if (!m) { topOut++; continue; }
    const student = [m.roll, m.name].filter(Boolean).join(', ');
    let i = top.findIndex(x => norm(x.student) === norm(student));
    if (i < 0) i = top.findIndex(x => !x.student);
    if (i < 0) { noRoom++; continue; }
    const cur = top[i]!;
    if (!cur.student) { cur.student = student; cur.year = m.year || t.year; cells++; }
    t.ratings.forEach((v, j) => { if (v && (mode === 'replace' || !cur.ratings[j]) && cur.ratings[j] !== v) { cur.ratings[j] = v; cells++; } });
  }
  add('Top 5 Mentees', cells);
  if (topOut) notes.push(`${topOut} top mentee${topOut === 1 ? ' is' : 's are'} not on your mentee list and ${topOut === 1 ? 'was' : 'were'} left out.`);

  // Papers and patents (5 each), matched by title
  const pa = mergeList(p.papers as any, f.papers, x => x.title || '', () => blankOf(PAPER_KEYS), mode, 5);
  const pt = mergeList(p.patents as any, f.patents, x => x.title || '', () => blankOf(PATENT_KEYS), mode, 5);
  add('Publications and IP', pa.changed + pt.changed); noRoom += pa.noRoom + pt.noRoom;

  // Connections (5 each), matched by the person, else the company
  const connId = (x: Rec) => x.person || x.org || '';
  const al = mergeList(p.alumni as any, f.alumni, connId, () => blankOf(CONN_ROWS.map(r => r[0])), mode, 5);
  const ind = mergeList(p.industry as any, f.industry, connId, () => blankOf(CONN_ROWS.map(r => r[0])), mode, 5);
  add('Alumni Connections', al.changed); add('Industry Connections', ind.changed); noRoom += al.noRoom + ind.noRoom;

  // Creative assignments, matched by problem statement
  const cr = mergeList(p.creative as any, f.creative, x => x.problem || x.idea || '', () => blankOf(CREATIVE_KEYS), mode, 18);
  add('Creative Assignments', cr.changed); noRoom += cr.noRoom;

  if (noRoom) notes.push(`${noRoom} entr${noRoom === 1 ? 'y' : 'ies'} did not fit: the page holds 6 programmes, 5 papers, 5 patents, 5 connections of each kind and 5 top mentees.`);
  notes.push('Your name and institutional email stay as the portal has them.');

  let warning: string | undefined;
  const fe = norm(f.profile.email); const pe = norm(p.profile.email);
  const fn = norm(f.profile.full_name); const pn = norm(p.profile.full_name);
  if ((fe && pe && fe !== pe) || (!(fe && pe) && fn && pn && !fn.includes(pn) && !pn.includes(fn))) {
    warning = `This file looks like ${f.profile.full_name || f.profile.email}'s profile, not yours. Import only if that is what you mean.`;
  }
  return {
    next: { ...p, profile: prof, teaching, fdp, training, workshops, mentees, top_mentees: top, papers: pa.list as Paper[], patents: pt.list as Patent[],
      alumni: al.list as Connection[], industry: ind.list as Connection[], creative: cr.list as Creative[] },
    sections: sections.filter(s => s.cells), notes, warning,
  };
}
