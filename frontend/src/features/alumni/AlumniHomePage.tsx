/**
 * The alumni portal: an alum keeps their career record up to date, says how they can help the department,
 * gives the yearly programme feedback, and manages their password. They see only their own record.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Briefcase, CalendarClock, HandHeart, KeyRound, MessageSquareText, Plus, Save, Trash2 } from 'lucide-react';
import { AlumniSessionsTab, useAlumniSessions } from './AlumniSessionsTab';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { BouncingDots } from '../../components/common/BouncingDots';

const card = 'bg-surface border border-borderLine rounded-2xl shadow-sm';
const input = 'w-full px-3 py-2 text-xs rounded-xl border border-borderLine bg-background text-textPrimary focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/40';
const lbl = 'text-[11px] font-bold text-textSecondary';
const btnPrimary = 'px-4 py-2 rounded-xl text-xs font-bold bg-brand-primary text-white hover:opacity-90 disabled:opacity-50 inline-flex items-center gap-1.5';
type Tab = 'career' | 'help' | 'sessions' | 'feedback' | 'account';
const TABS: [Tab, string, React.FC<{ className?: string }>][] = [
  ['career', 'My career', Briefcase], ['help', 'How I can help', HandHeart], ['sessions', 'Session requests', CalendarClock], ['feedback', 'Feedback', MessageSquareText], ['account', 'Account', KeyRound],
];
const fmt = (d?: string | null) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

function Note({ ok, text }: { ok: boolean; text: string }) {
  return <div role="status" className={`rounded-xl px-4 py-2.5 text-xs font-bold ${ok ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300' : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'}`}>{text}</div>;
}

export const AlumniHomePage: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const tab = (TABS.some(t => t[0] === params.get('tab')) ? params.get('tab') : 'career') as Tab;
  const q = useQuery<any>({ queryKey: ['alumniMe'], queryFn: api.getAlumniMe });
  const [rec, setRec] = useState<any>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const qc = useQueryClient();
  const sessions = useAlumniSessions();
  const waiting: number = sessions.data?.waiting || 0;
  useEffect(() => { if (q.data?.record && !rec) setRec(q.data.record); }, [q.data, rec]);

  if (q.isLoading || (!rec && !q.error)) return <div className="p-10 text-center"><BouncingDots size="md" className="text-textMuted" /></div>;
  if (q.error) return <div className={`${card} p-6 text-sm text-rose-600`}>{(q.error as any).message}</div>;
  const opts = q.data.options;
  const set = (patch: any) => { setRec({ ...rec, ...patch }); setMsg(null); };
  const save = async () => {
    setSaving(true); setMsg(null);
    try {
      const r = await api.saveAlumniMe(rec);
      setRec(r.record); qc.invalidateQueries({ queryKey: ['alumniMe'] });
      setMsg({ ok: true, text: 'Saved. Thank you for keeping your details up to date.' });
    } catch (e: any) { setMsg({ ok: false, text: e?.message || 'Could not save. Please try again.' }); } finally { setSaving(false); }
  };
  const ayStart = `${String(q.data.feedback.academic_year).slice(0, 4)}-06-01`;
  const stale = !rec.self_updated_at || String(rec.self_updated_at).slice(0, 10) < ayStart;

  return (
    <div className="space-y-4 max-w-4xl">
      <div>
        <h1 className="text-xl font-black text-textPrimary">Welcome back, {rec.name.split(' ')[0]}</h1>
        <p className="text-xs text-textSecondary mt-0.5">{rec.roll_number} · {rec.department} · Batch {rec.batch || '—'}
          {rec.self_updated_at && <> · Last updated {fmt(rec.self_updated_at)}</>}</p>
      </div>
      {stale && tab === 'career' && (
        <div className="rounded-xl px-4 py-2.5 text-xs bg-amber-50 text-amber-900 border border-amber-200 dark:bg-amber-950/30 dark:text-amber-200 dark:border-amber-800">
          <b>Please check your details for {q.data.feedback.academic_year}.</b> The department reports where its graduates are each year (NBA and NAAC).</div>
      )}
      {waiting > 0 && tab !== 'sessions' && (
        <div role="status" className="rounded-xl px-4 py-2.5 text-xs bg-sky-50 text-sky-900 border border-sky-200 dark:bg-sky-950/30 dark:text-sky-200 dark:border-sky-800 flex flex-wrap items-center gap-3">
          <CalendarClock className="w-4 h-4 shrink-0" aria-hidden />
          <span className="flex-1 min-w-[200px]"><b>{waiting === 1 ? 'A faculty member has invited you for a session.' : `Faculty have invited you for ${waiting} sessions.`}</b> Please reply so they can plan.</span>
          <button type="button" className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-brand-primary text-white" onClick={() => { setParams({ tab: 'sessions' }); setMsg(null); }}>See {waiting === 1 ? 'the request' : 'requests'}</button>
        </div>
      )}
      <div className="flex flex-wrap gap-1.5" role="tablist">
        {TABS.map(([k, l, Icon]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => { setParams({ tab: k }); setMsg(null); }}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border inline-flex items-center gap-1.5 ${tab === k ? 'bg-brand-primary text-white border-brand-primary' : 'border-borderLine text-textSecondary hover:bg-surface-2'}`}>
            <Icon className="w-3.5 h-3.5" />{l}{k === 'sessions' && waiting > 0 && <span className={`px-1.5 rounded-full text-[10px] ${tab === k ? 'bg-white/25' : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'}`} aria-label={`${waiting} waiting`}>{waiting}</span>}</button>
        ))}
      </div>
      {msg && (tab === 'career' || tab === 'help') && <Note {...msg} />}

      {tab === 'career' && <CareerTab rec={rec} set={set} statuses={opts.statuses} />}
      {tab === 'help' && <HelpTab rec={rec} set={set} opts={opts} />}
      {(tab === 'career' || tab === 'help') && (
        <div className="flex justify-end"><button type="button" className={btnPrimary} disabled={saving} onClick={save}>{saving ? <BouncingDots size="xs" /> : <Save className="w-3.5 h-3.5" />}Save</button></div>
      )}
      {tab === 'sessions' && <AlumniSessionsTab />}
      {tab === 'feedback' && <FeedbackTab />}
      {tab === 'account' && <AccountTab email={q.data.email} rec={rec} />}
    </div>
  );
};

function CareerTab({ rec, set, statuses }: { rec: any; set: (p: any) => void; statuses: string[] }) {
  const c = rec.career;
  const setC = (p: any) => set({ career: { ...c, ...p } });
  const f = (k: string, text: string, type = 'text') => (
    <label className="block"><span className={lbl}>{text}</span><input id={`al-${k}`} type={type} value={rec[k] ?? ''} onChange={e => set({ [k]: e.target.value })} className={`${input} mt-1`} /></label>
  );
  const t = (k: string, text: string, hint: string) => (
    <label className="block"><span className={lbl}>{text}</span>
      <textarea id={`al-${k}`} rows={2} value={c[k] ?? ''} placeholder={hint} onChange={e => setC({ [k]: e.target.value })} className={`${input} mt-1 resize-y`} /></label>
  );
  return (
    <div className="space-y-4">
      <section className={`${card} p-4 space-y-3`}>
        <h2 className="text-sm font-black text-textPrimary">What you are doing now</h2>
        <div className="grid sm:grid-cols-3 gap-3">
          <label className="block"><span className={lbl}>Status</span>
            <select id="al-status" value={rec.status || 'Other'} onChange={e => set({ status: e.target.value })} className={`${input} mt-1`}>{statuses.map(s => <option key={s}>{s}</option>)}</select></label>
          {rec.status === 'Higher Studies' ? <>{f('institute', 'Institute / university')}{f('course', 'Course (e.g. MS Computer Science)')}</>
            : <>{f('organization', rec.status === 'Entrepreneur' ? 'Company you founded' : 'Company / organisation')}{f('role_title', 'Role / designation')}</>}
          {f('location', 'City')}{f('country', 'Country')}{f('phone', 'Phone', 'tel')}
        </div>
        {f('linkedin_url', 'LinkedIn profile URL', 'url')}
        <p className="text-[11px] text-textMuted">Only department staff can see your details. Students and other alumni cannot.</p>
      </section>

      <section className={`${card} p-4 space-y-3`}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-black text-textPrimary">Career so far</h2>
          {c.timeline.length < 12 && <button type="button" className="text-[11px] font-bold text-brand-primary inline-flex items-center gap-1"
            onClick={() => setC({ timeline: [...c.timeline, { org: '', role: '', from: '', to: '' }] })}><Plus className="w-3 h-3" />Add a job</button>}
        </div>
        {c.timeline.length === 0 && <p className="text-xs text-textMuted">Add earlier jobs and internships after graduation, newest first.</p>}
        {c.timeline.map((j: any, i: number) => (
          <div key={i} className="grid grid-cols-2 sm:grid-cols-[1.3fr_1.3fr_.6fr_.6fr_auto] gap-2 items-end">
            {(['org', 'role', 'from', 'to'] as const).map(k => (
              <label key={k} className="block"><span className={lbl}>{{ org: 'Company', role: 'Role', from: 'From (year)', to: 'To (year or now)' }[k]}</span>
                <input id={`al-tl-${i}-${k}`} value={j[k]} onChange={e => setC({ timeline: c.timeline.map((x: any, m: number) => (m === i ? { ...x, [k]: e.target.value } : x)) })} className={`${input} mt-1`} /></label>
            ))}
            <button type="button" aria-label={`Remove job ${i + 1}`} className="p-2 text-textMuted hover:text-rose-600" onClick={() => setC({ timeline: c.timeline.filter((_: any, m: number) => m !== i) })}><Trash2 className="w-3.5 h-3.5" /></button>
          </div>
        ))}
      </section>

      <section className={`${card} p-4 grid sm:grid-cols-2 gap-3`}>
        {t('skills', 'Skills and tech stack', 'e.g. Java, Spring Boot, AWS, Kubernetes')}
        {t('exams', 'Competitive exams cleared', 'e.g. GATE 2024 (AIR 1520), GRE 318')}
        {t('certifications', 'Certifications', 'e.g. AWS Solutions Architect Associate')}
        {t('achievements', 'Achievements', 'Promotions, awards, patents, a startup…')}
      </section>
    </div>
  );
}

function HelpTab({ rec, set, opts }: { rec: any; set: (p: any) => void; opts: any }) {
  const h = rec.help;
  const setH = (k: string, p: any) => set({ help: { ...h, [k]: { ...h[k], ...p } } });
  return (
    <div className="space-y-4">
      <section className={`${card} p-4 space-y-1`}>
        <h2 className="text-sm font-black text-textPrimary">How would you like to help?</h2>
        <p className="text-xs text-textSecondary">Tick what you are willing to do. Your HOD will contact you when something fits; you can always say no then.</p>
        <ul className="divide-y divide-borderLine mt-2">
          {opts.help.map((o: any) => (
            <li key={o.key} className="py-2.5 flex flex-wrap items-center gap-x-4 gap-y-2">
              <label className="flex items-center gap-2 text-xs font-bold text-textPrimary flex-1 min-w-[220px] cursor-pointer">
                <input id={`help-${o.key}`} type="checkbox" checked={!!h[o.key]?.yes} onChange={e => setH(o.key, { yes: e.target.checked })} className="w-4 h-4 accent-[var(--brand-primary,#ea580c)]" />{o.label}</label>
              {h[o.key]?.yes && (
                <div className="flex flex-wrap gap-2">
                  <select aria-label={`${o.label}: how`} value={h[o.key].mode} onChange={e => setH(o.key, { mode: e.target.value })} className={`${input} w-auto`}>
                    <option value="">Online or on campus?</option>{opts.modes.map((m: string) => <option key={m}>{m}</option>)}</select>
                  <select aria-label={`${o.label}: how often`} value={h[o.key].freq} onChange={e => setH(o.key, { freq: e.target.value })} className={`${input} w-auto`}>
                    <option value="">How often?</option>{opts.frequencies.map((m: string) => <option key={m}>{m}</option>)}</select>
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>
      <section className={`${card} p-4 grid sm:grid-cols-2 gap-3`}>
        <label className="block"><span className={lbl}>Topics you can speak or mentor on</span>
          <textarea id="help-topics" rows={3} value={h.topics} placeholder="e.g. Cloud-native apps, cracking product-company interviews" onChange={e => set({ help: { ...h, topics: e.target.value } })} className={`${input} mt-1 resize-y`} /></label>
        <label className="block"><span className={lbl}>Anything the department should know</span>
          <textarea id="help-notes" rows={3} value={h.notes} placeholder="e.g. Available on weekends; my company hires freshers in March" onChange={e => set({ help: { ...h, notes: e.target.value } })} className={`${input} mt-1 resize-y`} /></label>
      </section>
    </div>
  );
}

const SCALE = ['Poor', 'Fair', 'Good', 'Very good', 'Excellent'];
function FeedbackTab() {
  const q = useQuery<any>({ queryKey: ['alumniFeedback'], queryFn: api.getAlumniFeedback });
  const [a, setA] = useState<any>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (q.data && !a) setA(q.data.answers || { ratings: {} }); }, [q.data, a]);
  const groups = useMemo(() => {
    const r = q.data?.questions.ratings || [];
    return [['How well did the programme prepare you for…', r.filter((x: any) => x.group === 'po')], ['Rate the department on…', r.filter((x: any) => x.group === 'curriculum')]] as [string, any[]][];
  }, [q.data]);
  if (q.isLoading || !a) return <div className="p-10 text-center"><BouncingDots size="md" className="text-textMuted" /></div>;
  const total = q.data.questions.ratings.length;
  const done = Object.keys(a.ratings || {}).length;
  const send = async () => {
    if (done < total) { setMsg({ ok: false, text: `Rate every statement before sending: ${total - done} still to go.` }); return; }
    setBusy(true); setMsg(null);
    try { await api.saveAlumniFeedback(a); await q.refetch(); setMsg({ ok: true, text: `Thank you. Your feedback for ${q.data.academic_year} has reached the department.` }); }
    catch (e: any) { setMsg({ ok: false, text: e?.message || 'Could not send. Please try again.' }); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-4">
      <section className={`${card} p-4`}>
        <h2 className="text-sm font-black text-textPrimary">Feedback on your programme · {q.data.academic_year}</h2>
        <p className="text-xs text-textSecondary mt-0.5">Once a year. It goes into the department's curriculum review and accreditation reports. You can change it until the academic year ends.
          {q.data.submitted_at && <b className="text-emerald-700 dark:text-emerald-400"> Sent on {fmt(q.data.submitted_at)}.</b>}</p>
      </section>
      {groups.map(([title, list]) => (
        <section key={title} className={`${card} p-4`}>
          <h3 className="text-xs font-black text-textPrimary mb-2">{title}</h3>
          <ul className="divide-y divide-borderLine">
            {list.map((x: any) => (
              <li key={x.key} className="py-2 flex flex-wrap items-center gap-x-4 gap-y-1.5">
                <span id={`fb-${x.key}`} className="text-xs text-textPrimary flex-1 min-w-[220px]">{x.label}</span>
                <div role="radiogroup" aria-labelledby={`fb-${x.key}`} className="flex gap-1">
                  {SCALE.map((s, i) => {
                    const v = String(i + 1); const on = a.ratings?.[x.key] === v;
                    return <button key={v} type="button" role="radio" aria-checked={on} title={s} onClick={() => { setA((cur: any) => ({ ...cur, ratings: { ...cur.ratings, [x.key]: v } })); setMsg(null); }}
                      className={`w-8 h-8 rounded-lg text-xs font-black border tabular-nums ${on ? 'bg-brand-primary text-white border-brand-primary' : 'border-borderLine text-textSecondary hover:bg-surface-2'}`}>{v}</button>;
                  })}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="text-[11px] text-textMuted -mt-2">1 = Poor, 2 = Fair, 3 = Good, 4 = Very good, 5 = Excellent</p>
      <section className={`${card} p-4 space-y-3`}>
        {q.data.questions.texts.map((x: any) => (
          <label key={x.key} className="block"><span className={lbl}>{x.label}</span>
            <textarea id={`fb-${x.key}`} rows={3} value={a[x.key] || ''} onChange={e => { const v = e.target.value; setA((cur: any) => ({ ...cur, [x.key]: v })); }} className={`${input} mt-1 resize-y`} /></label>
        ))}
      </section>
      {msg && <Note {...msg} />}
      <div className="flex items-center justify-end gap-3">
        <span className="text-[11px] font-bold text-textMuted tabular-nums">{done} of {total} rated</span>
        <button type="button" className={btnPrimary} disabled={busy} onClick={send}>{busy && <BouncingDots size="xs" />}{q.data.submitted_at ? 'Update feedback' : 'Send feedback'}</button>
      </div>
    </div>
  );
}

function AccountTab({ email, rec }: { email: string; rec: any }) {
  const { user, login } = useAuth();
  const [f, setF] = useState({ cur: '', next: '', confirm: '' });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const change = async (e: React.FormEvent) => {
    e.preventDefault(); setMsg(null);
    if (f.next !== f.confirm) { setMsg({ ok: false, text: 'The two new passwords do not match.' }); return; }
    setBusy(true);
    try {
      const r = await api.changeAlumniPassword(f.cur, f.next);
      login(email, 'alumni', rec.roll_number, user?.name || rec.name, r.token, rec.department);   // keep this tab signed in
      setF({ cur: '', next: '', confirm: '' });
      setMsg({ ok: true, text: 'Password changed. You are signed out everywhere else.' });
    } catch (e: any) { setMsg({ ok: false, text: e?.message || 'Could not change the password.' }); } finally { setBusy(false); }
  };
  const pw = (k: keyof typeof f, text: string, ac: string) => (
    <label className="block"><span className={lbl}>{text}</span><input id={`acc-${k}`} type="password" autoComplete={ac} value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })} className={`${input} mt-1`} /></label>
  );
  return (
    <div className="grid md:grid-cols-2 gap-4">
      <section className={`${card} p-4 space-y-2 text-xs`}>
        <h2 className="text-sm font-black text-textPrimary">Your account</h2>
        <dl className="grid grid-cols-[110px_1fr] gap-y-1.5">
          <dt className="text-textMuted font-bold">Sign-in email</dt><dd className="text-textPrimary break-all">{email}</dd>
          <dt className="text-textMuted font-bold">Roll number</dt><dd className="text-textPrimary">{rec.roll_number}</dd>
          <dt className="text-textMuted font-bold">Department</dt><dd className="text-textPrimary">{rec.department}</dd>
          <dt className="text-textMuted font-bold">Batch</dt><dd className="text-textPrimary">{rec.batch || '—'}</dd>
        </dl>
        <p className="text-[11px] text-textMuted">To change your name, roll number, batch or sign-in email, contact your department.</p>
      </section>
      <form onSubmit={change} className={`${card} p-4 space-y-3`}>
        <h2 className="text-sm font-black text-textPrimary">Change password</h2>
        {pw('cur', 'Current password', 'current-password')}{pw('next', 'New password', 'new-password')}{pw('confirm', 'Confirm new password', 'new-password')}
        <p className="text-[11px] text-textMuted">At least 8 characters, with letters and numbers.</p>
        {msg && <Note {...msg} />}
        <button type="submit" className={btnPrimary} disabled={busy || !f.cur || !f.next}>{busy && <BouncingDots size="xs" />}Change password</button>
      </form>
    </div>
  );
}

export default AlumniHomePage;
