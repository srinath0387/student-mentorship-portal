/**
 * Alumni portal — accounts, the alum's own career profile, how they can help, and the yearly feedback.
 * Alumni sign in with a personal email and password; every account needs HOD approval. Alumni are
 * visible to staff only. Package is never collected from alumni.
 */

export const ALUMNI_PORTAL_DDL = [
  `CREATE TABLE IF NOT EXISTS alumni_accounts (
     id SERIAL PRIMARY KEY,
     email TEXT NOT NULL UNIQUE,
     password_hash TEXT NOT NULL,
     roll_number TEXT NOT NULL,
     name TEXT NOT NULL,
     department TEXT,
     batch TEXT,
     phone TEXT,
     matched BOOLEAN NOT NULL DEFAULT FALSE,
     alumni_id INT,
     status TEXT NOT NULL DEFAULT 'pending',
     note TEXT,
     decided_by TEXT,
     decided_at TIMESTAMPTZ,
     password_changed_at TIMESTAMPTZ,
     last_login_at TIMESTAMPTZ,
     created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
   )`,
  // one live account per roll number (a rejected request can be made again)
  `CREATE UNIQUE INDEX IF NOT EXISTS uq_alumni_accounts_roll_live ON alumni_accounts (UPPER(roll_number)) WHERE status IN ('pending', 'approved')`,
  `ALTER TABLE alumni ADD COLUMN IF NOT EXISTS career JSONB NOT NULL DEFAULT '{}'::jsonb`,
  `ALTER TABLE alumni ADD COLUMN IF NOT EXISTS help JSONB NOT NULL DEFAULT '{}'::jsonb`,
  `ALTER TABLE alumni ADD COLUMN IF NOT EXISTS self_updated_at TIMESTAMPTZ`,
  `CREATE TABLE IF NOT EXISTS alumni_feedback (
     id SERIAL PRIMARY KEY,
     alumni_id INT NOT NULL,
     department TEXT,
     batch TEXT,
     academic_year TEXT NOT NULL,
     answers JSONB NOT NULL DEFAULT '{}'::jsonb,
     created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
     updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
     UNIQUE (alumni_id, academic_year)
   )`,
];

/** What an alum may change in their own record (no package, no name/roll/batch/department) */
export const ALUMNI_OWN_FIELDS = ['phone', 'status', 'organization', 'role_title', 'location', 'country', 'institute', 'course', 'linkedin_url'] as const;

export const HELP_OPTIONS = [
  { key: 'lecture', label: 'Guest lecture or industry expert session' },
  { key: 'referrals', label: 'Job and internship referrals' },
  { key: 'mentoring', label: 'Mentoring students' },
  { key: 'mock_interviews', label: 'Mock interviews and resume reviews' },
  { key: 'industry_visit', label: 'Industry visit at my company' },
  { key: 'judging', label: 'Judging hackathons and projects' },
  { key: 'sponsoring', label: 'Sponsoring events or prizes' },
] as const;
export const HELP_MODES = ['Online', 'On campus', 'Either'];
export const HELP_FREQUENCIES = ['Once a year', 'Once a semester', 'Every month'];

/** NBA programme outcomes, as alumni are asked about them, then the curriculum questions */
export const FEEDBACK_RATINGS = [
  { key: 'PO1', group: 'po', label: 'Engineering knowledge: applying maths, science and engineering fundamentals' },
  { key: 'PO2', group: 'po', label: 'Problem analysis: identifying and analysing complex problems' },
  { key: 'PO3', group: 'po', label: 'Design and development of solutions' },
  { key: 'PO4', group: 'po', label: 'Investigating complex problems: experiments, data and conclusions' },
  { key: 'PO5', group: 'po', label: 'Modern tools: using current software and engineering tools' },
  { key: 'PO6', group: 'po', label: 'The engineer and society: safety, legal and cultural responsibilities' },
  { key: 'PO7', group: 'po', label: 'Environment and sustainability' },
  { key: 'PO8', group: 'po', label: 'Professional ethics' },
  { key: 'PO9', group: 'po', label: 'Working individually and in teams' },
  { key: 'PO10', group: 'po', label: 'Communication: writing, presenting and explaining' },
  { key: 'PO11', group: 'po', label: 'Project management and finance' },
  { key: 'PO12', group: 'po', label: 'Life-long learning: keeping up with new technology' },
  { key: 'C1', group: 'curriculum', label: 'How relevant the curriculum was to your job or studies' },
  { key: 'C2', group: 'curriculum', label: 'Laboratory and practical training' },
  { key: 'C3', group: 'curriculum', label: 'Industry exposure: internships, visits and guest lectures' },
  { key: 'C4', group: 'curriculum', label: 'Placement and career support' },
  { key: 'C5', group: 'curriculum', label: 'Teaching and mentoring by the faculty' },
] as const;
export const FEEDBACK_TEXTS = [
  { key: 'useful', label: 'Which subjects have been most useful in your career?' },
  { key: 'add', label: 'What should the department add to or change in the curriculum?' },
  { key: 'other', label: 'Anything else you would like to tell the department?' },
] as const;

const txt = (v: unknown, n = 300) => String(v ?? '').replace(/\s+$/g, '').trim().slice(0, n);

export interface Career { timeline: { org: string; role: string; from: string; to: string }[]; skills: string; exams: string; certifications: string; achievements: string }
export function cleanCareer(raw: any): Career {
  const b = raw && typeof raw === 'object' ? raw : {};
  return {
    timeline: (Array.isArray(b.timeline) ? b.timeline : []).slice(0, 12)
      .map((t: any) => ({ org: txt(t?.org, 150), role: txt(t?.role, 150), from: txt(t?.from, 20), to: txt(t?.to, 20) }))
      .filter((t: any) => t.org || t.role),
    skills: txt(b.skills, 600), exams: txt(b.exams, 400), certifications: txt(b.certifications, 600), achievements: txt(b.achievements, 1200),
  };
}

export type Help = Record<string, { yes: boolean; mode: string; freq: string }> & { topics?: any; notes?: any };
export function cleanHelp(raw: any): Record<string, any> {
  const b = raw && typeof raw === 'object' ? raw : {};
  const out: Record<string, any> = {};
  for (const o of HELP_OPTIONS) {
    const x = b[o.key] || {};
    out[o.key] = {
      yes: x.yes === true,
      mode: HELP_MODES.includes(x.mode) ? x.mode : '',
      freq: HELP_FREQUENCIES.includes(x.freq) ? x.freq : '',
    };
  }
  out.topics = txt(b.topics, 600);
  out.notes = txt(b.notes, 600);
  return out;
}
/** The kinds of help an alum offered, by label */
export const helpOffered = (help: any) => HELP_OPTIONS.filter(o => help?.[o.key]?.yes).map(o => o.key);

export function cleanFeedback(raw: any): { ratings: Record<string, string>; [k: string]: any } {
  const b = raw && typeof raw === 'object' ? raw : {};
  const ratings: Record<string, string> = {};
  for (const q of FEEDBACK_RATINGS) {
    const v = String(b.ratings?.[q.key] ?? '');
    if (/^[1-5]$/.test(v)) ratings[q.key] = v;
  }
  const out: any = { ratings };
  for (const q of FEEDBACK_TEXTS) out[q.key] = txt(b[q.key], 1500);
  return out;
}

/** Average rating (1–5) and response count per question, plus the written answers */
export function summariseFeedback(rows: { answers: any; batch?: string | null }[]) {
  const per = FEEDBACK_RATINGS.map(q => {
    const vals = rows.map(r => Number(r.answers?.ratings?.[q.key])).filter(n => n >= 1 && n <= 5);
    return { key: q.key, group: q.group, label: q.label, responses: vals.length, average: vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) / 100 : null };
  });
  const comments = FEEDBACK_TEXTS.map(q => ({
    key: q.key, label: q.label,
    answers: rows.map(r => ({ text: txt(r.answers?.[q.key], 1500), batch: r.batch || '' })).filter(a => a.text),
  }));
  return { responses: rows.length, ratings: per, comments };
}

const ROLL_RE = /^[0-9]{2}[0-9A-Z]{8}$/;
/** Sign-up form → clean values, or the first problem found */
export function cleanSignup(b: any): { ok: true; v: { roll_number: string; name: string; email: string; password: string; department: string; batch: string; phone: string } } | { ok: false; error: string } {
  const roll = String(b?.roll_number || '').toUpperCase().replace(/\s/g, '');
  const name = txt(b?.name, 120);
  const email = String(b?.email || '').trim().toLowerCase();
  const password = String(b?.password || '');
  if (!ROLL_RE.test(roll)) return { ok: false, error: 'Enter your 10-character roll number, for example 19091A0501.' };
  if (name.length < 3) return { ok: false, error: 'Enter your full name.' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 160) return { ok: false, error: 'Enter a valid personal email address.' };
  if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) return { ok: false, error: 'Use a password of at least 8 characters with letters and numbers.' };
  return { ok: true, v: { roll_number: roll, name, email, password, department: txt(b?.department, 80), batch: txt(b?.batch, 20), phone: txt(b?.phone, 20) } };
}

/** A temporary password the HOD can share (no look-alike characters) */
export function tempPassword(rand: (n: number) => number): string {
  const L = 'abcdefghjkmnpqrstuvwxyz'; const D = '23456789';
  let s = '';
  for (let i = 0; i < 6; i++) s += L[rand(L.length)];
  for (let i = 0; i < 3; i++) s += D[rand(D.length)];
  return s;
}
