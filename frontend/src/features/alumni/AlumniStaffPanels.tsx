/**
 * Staff views of the alumni portal: sign-up requests (HOD approves every alum) and the alumni dashboard —
 * coverage per batch, outcomes, who is willing to help, and the yearly programme feedback.
 */
import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, KeyRound, Linkedin, Mail, Phone, Search, Undo2, UserX } from 'lucide-react';
import { api } from '../../lib/api';
import { BouncingDots } from '../../components/common/BouncingDots';
import { VALID_DEPARTMENT_NAMES } from '../../lib/validation/auth';

const card = 'bg-surface border border-borderLine rounded-2xl shadow-sm';
const input = 'px-3 py-2 text-xs rounded-xl border border-borderLine bg-background font-semibold focus:outline-none';
const btn = 'px-2.5 py-1.5 rounded-lg text-[11px] font-bold border border-borderLine inline-flex items-center gap-1 hover:bg-surface-2 disabled:opacity-50';
const fmt = (d?: string | null) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const norm = (s: unknown) => String(s ?? '').toLowerCase().replace(/[^a-z ]/g, ' ').split(/\s+/).filter(w => w.length > 1);
/** Do the entered name and the college record's name share most of their words? */
const sameName = (a: string, b: string) => { const x = norm(a); const y = new Set(norm(b)); const hit = x.filter(w => y.has(w)).length; return hit >= Math.min(2, x.length, y.size); };

// ─────────────────────────────── Sign-up requests ───────────────────────────────
/** Ready reasons for sending a request back; the alum reads the reason when they try to sign in */
const SEND_BACK_REASONS = [
  'Roll number not found in our records. Check it and send the request again.',
  'Your name does not match the college record. Use your name as on your certificates.',
  'You belong to another department. Choose the right department and send it again.',
  'You already have an account. Sign in with the email you used before, or ask us to reset the password.',
];
const STATUS_TABS: [string, string][] = [['pending', 'Waiting'], ['approved', 'Approved'], ['rejected', 'Sent back'], ['disabled', 'Switched off']];

export function AlumniRequestsPanel() {
  const qc = useQueryClient();
  const [status, setStatus] = useState('pending');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [rejecting, setRejecting] = useState<{ id: number; note: string } | null>(null);
  const [temp, setTemp] = useState<{ id: number; password: string } | null>(null);
  const q = useQuery<any>({ queryKey: ['alumniAccounts', status], queryFn: () => api.getAlumniAccounts(status) });
  const refresh = () => { qc.invalidateQueries({ queryKey: ['alumniAccounts'] }); qc.invalidateQueries({ queryKey: ['alumniDashboard'] }); qc.invalidateQueries({ queryKey: ['alumni'] }); };
  const decide = useMutation({
    mutationFn: (v: { id: number; decision: any; note?: string }) => api.decideAlumniAccount(v.id, v.decision, v.note),
    onSuccess: (r: any) => { setMsg({ ok: true, text: r.message }); setRejecting(null); refresh(); },
    onError: (e: any) => setMsg({ ok: false, text: e.message || 'Could not save' }),
  });
  const reset = useMutation({
    mutationFn: (id: number) => api.resetAlumniPassword(id),
    onSuccess: (r, id) => { setTemp({ id, password: r.password }); setMsg(null); },
    onError: (e: any) => setMsg({ ok: false, text: e.message || 'Could not reset' }),
  });
  const counts = q.data?.counts || {};
  const rows: any[] = q.data?.accounts || [];

  return (
    <div className="space-y-3">
      <p className="text-xs text-textSecondary">Alumni sign in with a personal email. Check each request against the college record before approving: an approved alum can see and edit only their own record. If something is wrong, <b>Send back</b> the request with a reason; the alum can correct it and ask again.</p>
      <div className="flex flex-wrap gap-1.5" role="tablist">
        {STATUS_TABS.map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={status === k} onClick={() => { setStatus(k); setMsg(null); setTemp(null); }}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border ${status === k ? 'bg-brand-primary text-white border-brand-primary' : 'border-borderLine text-textSecondary hover:bg-surface-2'}`}>
            {l} <span className="tabular-nums opacity-80">· {counts[k] || 0}</span></button>
        ))}
      </div>
      {msg && <div role="status" className={`rounded-xl px-4 py-2.5 text-xs font-bold ${msg.ok ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300' : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'}`}>{msg.text}</div>}
      <div className={`${card} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead><tr className="bg-surface-2 border-b border-borderLine text-textMuted font-bold uppercase text-[10px] tracking-wider">
              <th className="py-2.5 px-4">Alum (as entered)</th><th className="py-2.5 px-3">College record</th><th className="py-2.5 px-3">Contact</th><th className="py-2.5 px-3">{status === 'pending' ? 'Requested' : 'Decided'}</th><th className="py-2.5 px-3 text-right">Actions</th>
            </tr></thead>
            <tbody className="divide-y divide-borderLine">
              {q.isLoading ? <tr><td colSpan={5} className="py-8 text-center"><BouncingDots size="sm" className="text-brand-primary" label="Loading…" /></td></tr>
                : rows.length === 0 ? <tr><td colSpan={5} className="py-8 text-center text-textMuted">{status === 'pending' ? 'No requests are waiting. New alumni requests appear here.' : 'None yet.'}</td></tr>
                : rows.map(a => {
                  const match = !a.record_name ? 'none' : sameName(a.name, a.record_name) ? 'ok' : 'differs';
                  return (
                    <tr key={a.id} className="align-top">
                      <td className="py-2.5 px-4"><div className="font-bold text-textPrimary">{a.name}</div>
                        <div className="text-[10px] text-textMuted">{a.roll_number} · {a.department || '—'} · Batch {a.batch || '—'}</div></td>
                      <td className="py-2.5 px-3">
                        {match === 'ok' && <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"><Check className="w-3 h-3" />Matches</span>}
                        {match === 'differs' && <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-800 dark:text-amber-300">Name differs</span>}
                        {match === 'none' && <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-700 dark:text-rose-300">Not in college records</span>}
                        {a.record_name && <div className="text-[10px] text-textMuted mt-1">{a.record_name} · {a.record_department || '—'} · {a.record_batch || '—'}</div>}
                      </td>
                      <td className="py-2.5 px-3 text-textSecondary"><div className="break-all">{a.email}</div>{a.phone && <div className="text-[10px] text-textMuted">{a.phone}</div>}</td>
                      <td className="py-2.5 px-3 text-textSecondary whitespace-nowrap">{fmt(status === 'pending' ? a.created_at : a.decided_at)}
                        {a.note && <div className="text-[10px] text-textMuted whitespace-normal max-w-[180px]">{a.note}</div>}
                        {status === 'approved' && <div className="text-[10px] text-textMuted">Last sign-in {fmt(a.last_login_at)}</div>}</td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1">
                          {status === 'pending' && (rejecting?.id === a.id ? (
                            <div className="text-left max-w-[300px] ml-auto space-y-1.5">
                              <p className="text-[11px] text-textSecondary">Send back to {a.name} with a reason. They read it when they try to sign in, and can correct their details and ask again.</p>
                              <div className="flex flex-col gap-1">
                                {SEND_BACK_REASONS.map(r => (
                                  <button key={r} type="button" onClick={() => setRejecting({ id: a.id, note: r })}
                                    className={`text-left px-2 py-1 rounded-lg border text-[10px] ${rejecting?.note === r ? 'border-brand-primary bg-brand-primary/10 text-textPrimary' : 'border-borderLine text-textSecondary hover:bg-surface-2'}`}>{r}</button>
                                ))}
                              </div>
                              <textarea aria-label="Reason (shown to the alum)" autoFocus rows={2} maxLength={300} value={rejecting?.note ?? ''} onChange={e => setRejecting({ id: a.id, note: e.target.value })} placeholder="Or write your own reason" className={`${input} w-full`} />
                              <div className="flex gap-1 justify-end">
                                <button type="button" className={btn} onClick={() => setRejecting(null)}>Cancel</button>
                                <button type="button" className={`${btn} bg-amber-600 text-white border-amber-600 hover:bg-amber-600 hover:opacity-90`} disabled={decide.isPending || !rejecting?.note.trim()} onClick={() => decide.mutate({ id: a.id, decision: 'reject', note: rejecting?.note.trim() })}><Undo2 className="w-3 h-3" />Send back</button>
                              </div>
                            </div>
                          ) : <>
                            <button type="button" className={`${btn} bg-brand-primary text-white border-brand-primary hover:bg-brand-primary hover:opacity-90`} disabled={decide.isPending} onClick={() => decide.mutate({ id: a.id, decision: 'approve' })}><Check className="w-3 h-3" />Approve</button>
                            <button type="button" className={btn} title="Return the request with a reason, so the alum can correct it" onClick={() => setRejecting({ id: a.id, note: '' })}><Undo2 className="w-3 h-3" />Send back</button>
                          </>)}
                          {status === 'approved' && <>
                            <button type="button" className={btn} disabled={reset.isPending} onClick={() => reset.mutate(a.id)}><KeyRound className="w-3 h-3" />Reset password</button>
                            <button type="button" className={btn} disabled={decide.isPending} onClick={() => decide.mutate({ id: a.id, decision: 'disable' })}><UserX className="w-3 h-3" />Switch off</button>
                          </>}
                          {status === 'disabled' && <button type="button" className={btn} disabled={decide.isPending} onClick={() => decide.mutate({ id: a.id, decision: 'enable' })}>Switch on</button>}
                        </div>
                        {temp?.id === a.id && (
                          <div role="status" className="mt-2 text-left rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800 p-2 text-[11px] text-amber-900 dark:text-amber-200 max-w-[260px] ml-auto">
                            Temporary password: <b className="font-mono tracking-wider select-all">{temp?.password}</b><br />Give it to {a.name} by phone or in person; they can change it under Account. It is shown only once.</div>
                        )}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────── Dashboard ───────────────────────────────
const OUTCOMES: [string, string][] = [['Employed', 'Employed'], ['Higher Studies', 'Higher studies'], ['Entrepreneur', 'Entrepreneurs'], ['Preparing', 'Preparing'], ['Other', 'Other']];

function Meter({ value, max = 5 }: { value: number | null; max?: number }) {
  const pct = value == null ? 0 : Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className="flex items-center gap-2 min-w-[140px]">
      <div className="h-2 flex-1 rounded-full bg-surface-2 overflow-hidden"><div className="h-full rounded-full bg-brand-primary" style={{ width: `${pct}%` }} /></div>
      <span className="w-8 text-right text-[11px] font-black text-textPrimary tabular-nums">{value == null ? '—' : value.toFixed(1)}</span>
    </div>
  );
}

export function AlumniDashboardPanel({ canDecide, isHod, onRequests }: { canDecide: boolean; isHod: boolean; onRequests: () => void }) {
  const [dept, setDept] = useState('All'); const [batch, setBatch] = useState('All'); const [ay, setAy] = useState('');
  const [help, setHelp] = useState('all'); const [search, setSearch] = useState('');
  const [copied, setCopied] = useState(false);
  const q = useQuery<any>({ queryKey: ['alumniDashboard', dept, batch, ay], queryFn: () => api.getAlumniDashboard({ department: dept, batch, ay }) });
  const d = q.data;
  const pool = useMemo(() => {
    const s = search.trim().toLowerCase();
    return (d?.pool || []).filter((p: any) => (help === 'all' || p.offers.some((o: any) => o.key === help))
      && (!s || [p.name, p.where, p.topics, p.skills, p.location].some(v => String(v || '').toLowerCase().includes(s))));
  }, [d, help, search]);
  const helpLabel = (k: string) => d?.help_options.find((o: any) => o.key === k)?.label || k;

  const reminder = () => {
    const url = `${window.location.origin}${window.location.pathname}#/alumni-login`;
    const text = `Dear RGMCET alumni${dept !== 'All' ? ` of ${dept}` : ''},\n\nPlease take two minutes to update where you are now, and tell us if you can help current students (a guest lecture, referrals or mentoring). Your department also asks for your yearly feedback on the programme.\n\nSign in: ${url}\nNew here? Choose "Request access" and enter your roll number; your HOD will approve it.\n\nThank you!`;
    navigator.clipboard?.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2500); }).catch(() => undefined);
  };

  if (q.isLoading) return <div className="p-10 text-center"><BouncingDots size="md" className="text-textMuted" /></div>;
  if (q.error || !d) return <div className={`${card} p-6 text-sm text-rose-600`}>{(q.error as any)?.message || 'Could not load'}</div>;
  const t = d.totals;
  const fb = d.feedback;

  return (
    <div className="space-y-4">
      <div className={`${card} p-3 flex flex-wrap items-center gap-2`}>
        {!isHod && <select aria-label="Department" value={dept} onChange={e => setDept(e.target.value)} className={input}><option value="All">All departments</option>{VALID_DEPARTMENT_NAMES.map(x => <option key={x}>{x}</option>)}</select>}
        <select aria-label="Batch" value={batch} onChange={e => setBatch(e.target.value)} className={input}><option value="All">All batches</option>{d.batch_list.map((b: string) => <option key={b}>{b}</option>)}</select>
        <span className="flex-1" />
        <button type="button" className={btn} onClick={reminder} title="Copy a message for WhatsApp, email or your alumni group">{copied ? <><Check className="w-3 h-3 text-emerald-600" />Copied</> : <><Copy className="w-3 h-3" />Copy reminder for alumni</>}</button>
      </div>

      <p className="text-sm text-textPrimary">
        <b className="tabular-nums">{t.alumni}</b> alumni on record · <b className="tabular-nums">{t.accounts}</b> signed up · <b className="tabular-nums">{t.updated}</b> updated since {fmt(d.academic_year_start)} · <b className="tabular-nums">{t.helpers}</b> willing to help
        {canDecide && d.pending_requests > 0 && <> · <button type="button" onClick={onRequests} className="font-bold text-amber-700 dark:text-amber-300 underline underline-offset-2">{d.pending_requests} sign-up request{d.pending_requests === 1 ? '' : 's'} waiting</button></>}
      </p>

      <section className={`${card} overflow-hidden`}>
        <h2 className="px-4 pt-3 text-sm font-black text-textPrimary">Batches</h2>
        <p className="px-4 text-[11px] text-textMuted">Where each batch is now. For NBA Criterion 4 and NAAC 5.2, counts come from the alumni records.</p>
        <div className="overflow-x-auto mt-2">
          <table className="w-full text-xs text-left">
            <thead><tr className="bg-surface-2 border-y border-borderLine text-textMuted font-bold uppercase text-[10px] tracking-wider">
              <th className="py-2 px-4">Batch</th><th className="py-2 px-3 text-right">Alumni</th><th className="py-2 px-3 text-right">Signed up</th><th className="py-2 px-3">Updated this year</th>
              {OUTCOMES.map(([, l]) => <th key={l} className="py-2 px-3 text-right">{l}</th>)}
            </tr></thead>
            <tbody className="divide-y divide-borderLine">
              {d.batches.length === 0 ? <tr><td colSpan={9} className="py-6 text-center text-textMuted">No alumni records yet. Import a passed-out batch under Directory.</td></tr>
                : d.batches.map((b: any) => (
                  <tr key={b.batch}>
                    <td className="py-2 px-4 font-bold text-textPrimary">{b.batch}</td>
                    <td className="py-2 px-3 text-right tabular-nums">{b.total}</td>
                    <td className="py-2 px-3 text-right tabular-nums">{b.accounts}</td>
                    <td className="py-2 px-3"><div className="flex items-center gap-2 min-w-[120px]"><div className="h-1.5 flex-1 rounded-full bg-surface-2 overflow-hidden"><div className="h-full rounded-full bg-emerald-600" style={{ width: `${b.total ? (b.updated / b.total) * 100 : 0}%` }} /></div><span className="tabular-nums text-[11px] text-textSecondary w-14 text-right">{b.updated} of {b.total}</span></div></td>
                    {OUTCOMES.map(([k]) => <td key={k} className="py-2 px-3 text-right tabular-nums text-textSecondary">{b[k] || 0}</td>)}
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </section>

      {(d.top_companies.length > 0 || d.study_countries.length > 0) && (
        <div className="grid md:grid-cols-2 gap-4">
          {[['Where they work', d.top_companies], ['Where they study abroad and at home', d.study_countries]].map(([title, list]: any) => (
            <section key={title} className={`${card} p-4`}>
              <h2 className="text-sm font-black text-textPrimary mb-2">{title}</h2>
              {list.length ? <div className="flex flex-wrap gap-1.5">{list.map((x: any) => <span key={x.name} className="px-2 py-0.5 rounded-lg bg-surface-2 text-[11px] font-semibold text-textSecondary">{x.name} · <span className="tabular-nums">{x.n}</span></span>)}</div>
                : <p className="text-xs text-textMuted">Nothing recorded yet.</p>}
            </section>
          ))}
        </div>
      )}

      <section className={`${card} p-4 space-y-3`}>
        <div>
          <h2 className="text-sm font-black text-textPrimary">Alumni willing to help</h2>
          <p className="text-[11px] text-textMuted">Use this for guest lectures and the Industry Experts sheet of the Course Execution Plan, referrals, mentoring and mock interviews.</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {[['all', 'Any help'], ...d.help_options.map((o: any) => [o.key, o.label])].map(([k, l]: any) => (
            <button key={k} type="button" aria-pressed={help === k} onClick={() => setHelp(k)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${help === k ? 'bg-brand-primary text-white border-brand-primary' : 'border-borderLine text-textSecondary hover:bg-surface-2'}`}>{l}</button>
          ))}
          <div className="relative ml-auto min-w-[200px] flex-1 sm:flex-none"><Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-textMuted" aria-hidden />
            <input aria-label="Search skills, topics, company" value={search} onChange={e => setSearch(e.target.value)} placeholder="Skill, topic, company, city" className={`${input} pl-8 w-full`} /></div>
        </div>
        {pool.length === 0 ? <p className="text-xs text-textMuted py-4 text-center">{d.pool.length ? 'No one matches these filters.' : 'No alumni have offered help yet. Share the reminder so they can sign in and tick what they can do.'}</p> : (
          <ul className="grid md:grid-cols-2 gap-3">
            {pool.map((p: any) => (
              <li key={p.id} className="rounded-xl border border-borderLine p-3 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div><p className="text-sm font-black text-textPrimary">{p.name}</p><p className="text-[11px] text-textSecondary">{p.where || p.status} · Batch {p.batch || '—'}{p.location ? ` · ${p.location}` : ''}</p></div>
                </div>
                <div className="flex flex-wrap gap-1">{p.offers.map((o: any) => (
                  <span key={o.key} className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-brand-soft text-brand-primary" title={[o.mode, o.freq].filter(Boolean).join(', ')}>{helpLabel(o.key)}{o.mode ? ` · ${o.mode}` : ''}</span>
                ))}</div>
                {(p.topics || p.skills) && <p className="text-[11px] text-textSecondary">{p.topics && <><b>Topics:</b> {p.topics} </>}{p.skills && <><b>Skills:</b> {p.skills}</>}</p>}
                <div className="flex flex-wrap gap-3 text-[11px] text-textSecondary pt-0.5">
                  {p.email && <span className="inline-flex items-center gap-1 break-all"><Mail className="w-3 h-3" aria-hidden />{p.email}</span>}
                  {p.phone && <span className="inline-flex items-center gap-1"><Phone className="w-3 h-3" aria-hidden />{p.phone}</span>}
                  {p.linkedin_url && <a href={p.linkedin_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand-primary"><Linkedin className="w-3 h-3" aria-hidden />LinkedIn</a>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={`${card} p-4 space-y-3`}>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-sm font-black text-textPrimary">Programme feedback from alumni</h2>
            <p className="text-[11px] text-textMuted">Average rating out of 5 · <span className="tabular-nums">{fb.responses}</span> response{fb.responses === 1 ? '' : 's'} in {fb.academic_year}. For the curriculum review and NBA / NAAC stakeholder feedback.</p>
          </div>
          {fb.years.length > 1 && <select aria-label="Academic year" value={fb.academic_year} onChange={e => setAy(e.target.value)} className={input}>{fb.years.map((y: string) => <option key={y}>{y}</option>)}</select>}
        </div>
        {fb.responses === 0 ? <p className="text-xs text-textMuted py-4 text-center">No feedback yet for {fb.academic_year}. Alumni give it under Feedback after they sign in.</p> : (
          <>
            <div className="grid lg:grid-cols-2 gap-x-6 gap-y-4">
              {[['Programme outcomes', 'po'], ['The department', 'curriculum']].map(([title, g]) => (
                <div key={g}>
                  <h3 className="text-[11px] font-black uppercase tracking-wider text-textSecondary mb-1.5">{title}</h3>
                  <table className="w-full text-xs"><tbody className="divide-y divide-borderLine">
                    {fb.ratings.filter((r: any) => r.group === g).map((r: any) => (
                      <tr key={r.key}><th scope="row" className="py-1.5 pr-3 text-left font-normal text-textPrimary"><b className="font-black">{r.key}</b> {r.label.split(':')[0]}</th><td className="py-1.5 w-[45%]"><Meter value={r.average} /></td></tr>
                    ))}
                  </tbody></table>
                </div>
              ))}
            </div>
            {fb.comments.map((c: any) => c.answers.length > 0 && (
              <details key={c.key} className="rounded-xl border border-borderLine p-3">
                <summary className="text-xs font-black text-textPrimary cursor-pointer">{c.label} <span className="font-bold text-textMuted tabular-nums">· {c.answers.length}</span></summary>
                <ul className="mt-2 space-y-1.5">{c.answers.map((x: any, i: number) => <li key={i} className="text-xs text-textSecondary border-l-2 border-borderLine pl-2">{x.text} <span className="text-[10px] text-textMuted">· Batch {x.batch || '—'}</span></li>)}</ul>
              </details>
            ))}
          </>
        )}
      </section>
    </div>
  );
}
