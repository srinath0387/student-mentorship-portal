/**
 * Session requests in the alumni portal: faculty invite the alum; they Accept, or say they are
 * "Not available this time" with a reason (required) and, if they can, another date.
 */
import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, Check, Clock, MapPin, Users } from 'lucide-react';
import { api } from '../../lib/api';
import { BouncingDots } from '../../components/common/BouncingDots';
import { fmtDate, fmtDuration, fmtTime } from './sessionFormat';

const card = 'bg-surface border border-borderLine rounded-2xl shadow-sm';
const input = 'w-full px-3 py-2 text-xs rounded-xl border border-borderLine bg-background text-textPrimary focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/40';
const btn = 'px-3 py-2 rounded-xl text-xs font-bold border border-borderLine text-textSecondary hover:bg-surface-2 disabled:opacity-50 inline-flex items-center gap-1.5';
const btnPrimary = 'px-4 py-2 rounded-xl text-xs font-bold bg-brand-primary text-white hover:opacity-90 disabled:opacity-50 inline-flex items-center gap-1.5';

/** Ready reasons; the alum can pick one and change it, or write their own */
const REASONS = [
  'I have work commitments on that date.',
  'I am travelling at that time.',
  'The topic is outside my area. I can suggest someone else.',
  'Please ask me again next semester.',
];
const STATUS: Record<string, { text: string; cls: string }> = {
  pending: { text: 'Waiting for your reply', cls: 'bg-amber-500/10 text-amber-800 dark:text-amber-300' },
  accepted: { text: 'You accepted', cls: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' },
  declined: { text: 'You were not available', cls: 'bg-slate-500/10 text-slate-700 dark:text-slate-300' },
  cancelled: { text: 'No longer needed', cls: 'bg-slate-500/10 text-textMuted' },
};

export const useAlumniSessions = () => useQuery<any>({ queryKey: ['alumniMySessions'], queryFn: api.getMyAlumniSessions, refetchInterval: 120000 });

export function AlumniSessionsTab() {
  const q = useAlumniSessions();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  if (q.isLoading) return <div className="p-10 text-center"><BouncingDots size="md" className="text-textMuted" /></div>;
  if (q.error) return <div className={`${card} p-6 text-sm text-rose-600`}>{(q.error as any).message}</div>;
  const list: any[] = q.data.requests || [];
  return (
    <div className="space-y-3">
      <section className={`${card} p-4`}>
        <h2 className="text-sm font-black text-textPrimary">Session requests</h2>
        <p className="text-xs text-textSecondary mt-0.5">Faculty of your department invite you here for a guest lecture, mentoring or mock interviews.
          When you accept, they get your email and phone number to plan it with you. If you can't make it, just tell them why; you can suggest another date.</p>
      </section>
      {msg && <div role="status" className={`rounded-xl px-4 py-2.5 text-xs font-bold ${msg.ok ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300' : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'}`}>{msg.text}</div>}
      {!list.length
        ? <div className={`${card} p-8 text-center text-xs text-textSecondary`}>No requests yet. Tell the department how you can help under <b>How I can help</b>, and faculty can invite you.</div>
        : list.map(r => <RequestCard key={r.id} r={r} today={q.data.today} onDone={setMsg} />)}
    </div>
  );
}

function RequestCard({ r, today, onDone }: { r: any; today: string; onDone: (m: { ok: boolean; text: string }) => void }) {
  const qc = useQueryClient();
  const [mode, setMode] = useState<'none' | 'accept' | 'decline'>('none');
  const [note, setNote] = useState('');
  const [alt, setAlt] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const past = r.session_date < today;
  const reply = useMutation({
    mutationFn: (answer: 'accept' | 'decline') => api.replyAlumniSession(r.id, { answer, note: note.trim() || undefined, alt_date: answer === 'decline' ? alt || undefined : undefined }),
    onSuccess: (res: any) => { onDone({ ok: true, text: res.message }); setMode('none'); setNote(''); setAlt(''); qc.invalidateQueries({ queryKey: ['alumniMySessions'] }); },
    onError: (e: any) => setErr(e.message || 'Could not send your reply'),
  });
  const s = STATUS[r.status] || STATUS.pending;
  const open = (m: 'accept' | 'decline') => { setMode(m); setErr(null); setNote(''); setAlt(''); };
  const sendDecline = () => { if (note.trim().length < 3) { setErr('Please tell them why, so they can plan.'); return; } reply.mutate('decline'); };

  return (
    <article className={`${card} p-4 space-y-2.5 ${r.status === 'cancelled' || past ? 'opacity-75' : ''}`}>
      <div className="flex flex-wrap items-start gap-2">
        <div className="flex-1 min-w-[220px]">
          <p className="text-sm font-black text-textPrimary">{r.kind_label}: {r.topic}</p>
          <p className="text-[11px] text-textSecondary mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5">
            <span className="inline-flex items-center gap-1"><CalendarDays className="w-3 h-3" />{fmtDate(r.session_date)}</span>
            {r.session_time && <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" />{fmtTime(r.session_time)}{r.duration_mins ? ` · ${fmtDuration(r.duration_mins)}` : ''}</span>}
            {r.mode && <span className="inline-flex items-center gap-1"><MapPin className="w-3 h-3" />{r.mode}</span>}
            {r.audience && <span className="inline-flex items-center gap-1"><Users className="w-3 h-3" />{r.audience}</span>}
          </p>
        </div>
        <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-black ${s.cls}`}>{past && r.status === 'pending' ? 'Date passed' : s.text}</span>
      </div>
      <p className="text-xs text-textSecondary">From <b className="text-textPrimary">{r.from.name}</b>{r.from.department ? `, ${r.from.department}` : ''} · <span className="break-all">{r.from.email}</span></p>
      {r.message && <p className="text-xs text-textPrimary bg-surface-2 rounded-xl px-3 py-2 whitespace-pre-line">{r.message}</p>}
      {r.status === 'accepted' && r.reply_note && <p className="text-[11px] text-textSecondary">Your note: “{r.reply_note}”</p>}
      {r.status === 'declined' && <p className="text-[11px] text-textSecondary">Your reason: {r.reply_note}{r.alt_date ? ` · You suggested ${fmtDate(r.alt_date)}` : ''}</p>}
      {r.status === 'cancelled' && <p className="text-[11px] text-textSecondary">The department cancelled this request{r.cancel_note ? `: ${r.cancel_note}` : ''}. No reply is needed.</p>}

      {!past && mode === 'none' && r.status === 'pending' && (
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className={btn} onClick={() => open('decline')}>Not available this time</button>
          <button type="button" className={btnPrimary} onClick={() => open('accept')}><Check className="w-3.5 h-3.5" />Accept</button>
        </div>
      )}
      {!past && mode === 'none' && r.status === 'accepted' && (
        <div className="flex justify-end"><button type="button" className="text-[11px] font-bold text-textSecondary underline" onClick={() => open('decline')}>I can't make it any more</button></div>
      )}

      {mode === 'accept' && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 space-y-2">
          <label className="block"><span className="text-[11px] font-bold text-textSecondary">A note for {r.from.name} (optional)</span>
            <textarea id={`sess-${r.id}-note`} rows={2} maxLength={500} value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. Happy to! I will share the slides a day before." className={`${input} mt-1 resize-y`} /></label>
          <p className="text-[11px] text-textMuted">{r.from.name} will get your email and phone number to plan the session.</p>
          {err && <p role="alert" className="text-xs font-bold text-rose-600">{err}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" className={btn} onClick={() => setMode('none')}>Back</button>
            <button type="button" className={btnPrimary} disabled={reply.isPending} onClick={() => reply.mutate('accept')}>{reply.isPending ? <BouncingDots size="xs" /> : <Check className="w-3.5 h-3.5" />}Confirm, I'll take it</button>
          </div>
        </div>
      )}
      {mode === 'decline' && (
        <div className="rounded-xl border border-borderLine bg-surface-2/50 p-3 space-y-2">
          <p className="text-xs font-bold text-textPrimary">Let {r.from.name} know why you can't take it</p>
          <div className="flex flex-wrap gap-1.5">
            {REASONS.map(x => (
              <button key={x} type="button" onClick={() => { setNote(x); setErr(null); }}
                className={`text-left px-2.5 py-1 rounded-lg border text-[11px] ${note === x ? 'border-brand-primary bg-brand-primary/10 text-textPrimary' : 'border-borderLine text-textSecondary hover:bg-surface-2'}`}>{x}</button>
            ))}
          </div>
          <textarea id={`sess-${r.id}-reason`} aria-label="Reason" rows={2} maxLength={500} value={note} onChange={e => { setNote(e.target.value); setErr(null); }}
            placeholder="Or write it in your own words" className={`${input} resize-y`} />
          <label className="flex flex-wrap items-center gap-2 text-[11px] text-textSecondary"><span className="font-bold">I could do it on (optional)</span>
            <input id={`sess-${r.id}-alt`} type="date" min={today} value={alt} onChange={e => setAlt(e.target.value)} className={`${input} w-auto`} /></label>
          {err && <p role="alert" className="text-xs font-bold text-rose-600">{err}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" className={btn} onClick={() => setMode('none')}>Back</button>
            <button type="button" className={btnPrimary} disabled={reply.isPending || !note.trim()} onClick={sendDecline}>{reply.isPending && <BouncingDots size="xs" />}Send reply</button>
          </div>
        </div>
      )}
    </article>
  );
}
