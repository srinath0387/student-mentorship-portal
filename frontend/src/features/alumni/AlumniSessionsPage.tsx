/**
 * Alumni Sessions (staff): invite an alum for a guest lecture, mentoring, mock interviews… and follow the
 * replies. The alum answers in the alumni portal: Accept, or Not available with a reason (and another date
 * if they can). Their email and phone appear here only after they accept.
 */
import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { CalendarDays, Check, Clock, Handshake, Mail, MapPin, Phone, Search, Send, X } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { BouncingDots } from '../../components/common/BouncingDots';
import { fmtDate, fmtDuration, fmtTime } from './sessionFormat';

const card = 'bg-surface border border-borderLine rounded-2xl shadow-sm';
const input = 'w-full px-3 py-2 text-xs rounded-xl border border-borderLine bg-background text-textPrimary focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/40';
const lbl = 'text-[11px] font-bold text-textSecondary';
const btn = 'px-3 py-1.5 rounded-lg text-[11px] font-bold border border-borderLine text-textSecondary hover:bg-surface-2 disabled:opacity-50 inline-flex items-center gap-1';
const btnPrimary = 'px-3 py-1.5 rounded-lg text-[11px] font-bold bg-brand-primary text-white hover:opacity-90 disabled:opacity-50 inline-flex items-center gap-1';
const todayIso = () => new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
const DURATIONS = [30, 45, 60, 90, 120, 180];

/** Status as the faculty sees it */
const STAFF_STATUS: Record<string, { text: string; cls: string }> = {
  pending: { text: 'Waiting for reply', cls: 'bg-amber-500/10 text-amber-800 dark:text-amber-300' },
  accepted: { text: 'Accepted', cls: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' },
  declined: { text: 'Not available', cls: 'bg-slate-500/10 text-slate-700 dark:text-slate-300' },
  cancelled: { text: 'Cancelled', cls: 'bg-slate-500/10 text-textMuted' },
};
const Chip = ({ s, map }: { s: string; map: Record<string, { text: string; cls: string }> }) => {
  const m = map[s] || map.pending;
  return <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-black ${m.cls}`}>{m.text}</span>;
};

export const AlumniSessionsPage: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const { user } = useAuth();
  const overseer = ['hod', 'admin', 'principal', 'director', 'management', 'program_chair'].includes(String(user?.role));
  const reqs = useQuery<any>({ queryKey: ['alumniSessions'], queryFn: api.getAlumniSessions });
  const list: any[] = reqs.data?.requests || [];
  const waiting = list.filter(r => r.status === 'pending').length;
  const tab = params.get('tab') === 'invite' || (!params.get('tab') && !reqs.isLoading && !list.length) ? 'invite' : 'requests';

  return (
    <div className="space-y-4 max-w-5xl">
      <div>
        <h1 className="text-xl font-black text-textPrimary flex items-center gap-2"><Handshake className="w-5 h-5 text-brand-primary" />Alumni Sessions</h1>
        <p className="text-xs text-textSecondary mt-0.5 max-w-3xl">Invite our alumni for a guest lecture, mentoring or mock interviews. The alum replies in the alumni portal:
          they accept, or tell you why they are not available (and may suggest another date). Their email and phone appear here once they accept.</p>
      </div>
      <div className="flex flex-wrap gap-1.5" role="tablist">
        {([['requests', overseer ? 'Requests' : 'My requests'], ['invite', 'Invite an alum']] as const).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setParams({ tab: k })}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border ${tab === k ? 'bg-brand-primary text-white border-brand-primary' : 'border-borderLine text-textSecondary hover:bg-surface-2'}`}>
            {l}{k === 'requests' && waiting > 0 && <span className={`ml-1.5 px-1.5 rounded-full text-[10px] ${tab === k ? 'bg-white/25' : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'}`}>{waiting} waiting</span>}</button>
        ))}
      </div>
      {tab === 'requests' ? <RequestList q={reqs} overseer={overseer} onInvite={() => setParams({ tab: 'invite' })} />
        : <InviteList onSent={() => { void reqs.refetch(); setParams({ tab: 'requests' }); }} />}
    </div>
  );
};

function RequestList({ q, overseer, onInvite }: { q: any; overseer: boolean; onInvite: () => void }) {
  const qc = useQueryClient();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [cancelling, setCancelling] = useState<number | null>(null);
  const cancel = useMutation({
    mutationFn: (id: number) => api.cancelAlumniSession(id),
    onSuccess: (r: any) => { setMsg({ ok: true, text: r.message }); setCancelling(null); qc.invalidateQueries({ queryKey: ['alumniSessions'] }); },
    onError: (e: any) => setMsg({ ok: false, text: e.message || 'Could not cancel' }),
  });
  if (q.isLoading) return <div className="p-10 text-center"><BouncingDots size="md" className="text-textMuted" /></div>;
  if (q.error) return <div className={`${card} p-6 text-sm text-rose-600`}>{q.error.message}</div>;
  const list: any[] = q.data?.requests || [];
  if (!list.length) return (
    <div className={`${card} p-8 text-center space-y-2`}>
      <p className="text-sm font-bold text-textPrimary">No requests yet</p>
      <p className="text-xs text-textSecondary">Find an alum who offered to help and invite them for a session.</p>
      <button type="button" className={btnPrimary} onClick={onInvite}><Send className="w-3 h-3" />Invite an alum</button>
    </div>
  );
  const today = todayIso();
  return (
    <div className="space-y-2.5">
      {msg && <div role="status" className={`rounded-xl px-4 py-2.5 text-xs font-bold ${msg.ok ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300' : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'}`}>{msg.text}</div>}
      {list.map(r => {
        const past = r.session_date < today;
        return (
          <article key={r.id} className={`${card} p-4 space-y-2 ${r.status === 'cancelled' || past ? 'opacity-75' : ''}`}>
            <div className="flex flex-wrap items-start gap-2">
              <div className="flex-1 min-w-[220px]">
                <p className="text-sm font-black text-textPrimary">{r.kind_label}: {r.topic}</p>
                <p className="text-[11px] text-textSecondary mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5">
                  <span className="inline-flex items-center gap-1"><CalendarDays className="w-3 h-3" />{fmtDate(r.session_date)}</span>
                  {r.session_time && <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" />{fmtTime(r.session_time)}{r.duration_mins ? ` · ${fmtDuration(r.duration_mins)}` : ''}</span>}
                  {r.mode && <span className="inline-flex items-center gap-1"><MapPin className="w-3 h-3" />{r.mode}</span>}
                  {r.audience && <span>For {r.audience}</span>}
                </p>
              </div>
              <Chip s={r.status} map={STAFF_STATUS} />
            </div>
            <p className="text-xs text-textPrimary"><b>{r.alum_name}</b> <span className="text-textMuted">· Batch {r.alum_batch || '—'}{r.alum_where ? ` · ${r.alum_where}` : ''}</span>
              {overseer && !r.mine && <span className="text-textMuted"> · asked by {r.requester_name || r.requested_by}</span>}</p>
            {r.status === 'accepted' && (
              <div className="rounded-xl bg-emerald-500/5 border border-emerald-500/20 px-3 py-2 text-xs space-y-1">
                <p className="font-bold text-emerald-800 dark:text-emerald-300">{r.alum_name} will take this session. Contact them to plan it.</p>
                {r.reply_note && <p className="text-textPrimary">“{r.reply_note}”</p>}
                <p className="flex flex-wrap gap-x-4 gap-y-1 text-textSecondary">
                  {r.contact?.email && <a className="inline-flex items-center gap-1 text-brand-primary font-bold break-all" href={`mailto:${r.contact.email}`}><Mail className="w-3 h-3" />{r.contact.email}</a>}
                  {r.contact?.phone && <a className="inline-flex items-center gap-1 text-brand-primary font-bold" href={`tel:${r.contact.phone}`}><Phone className="w-3 h-3" />{r.contact.phone}</a>}
                </p>
              </div>
            )}
            {r.status === 'declined' && (
              <div className="rounded-xl bg-surface-2 px-3 py-2 text-xs space-y-0.5">
                <p className="text-textPrimary"><b>Reason:</b> {r.reply_note}</p>
                {r.alt_date && <p className="text-textPrimary"><b>They suggested another date:</b> {fmtDate(r.alt_date)}. Send a new request for that date if it suits you.</p>}
              </div>
            )}
            {r.status === 'cancelled' && r.cancel_note && <p className="text-[11px] text-textMuted">Cancelled: {r.cancel_note}</p>}
            {['pending', 'accepted'].includes(r.status) && !past && (r.mine || overseer) && (
              <div className="flex flex-wrap items-center justify-end gap-1.5">
                {cancelling === r.id ? <>
                  <span className="text-[11px] text-textSecondary">Cancel this request? {r.alum_name} will see that it is no longer needed.</span>
                  <button type="button" className={btn} onClick={() => setCancelling(null)}>Keep it</button>
                  <button type="button" className={`${btn} text-rose-700`} disabled={cancel.isPending} onClick={() => cancel.mutate(r.id)}><X className="w-3 h-3" />Cancel request</button>
                </> : <button type="button" className={btn} onClick={() => setCancelling(r.id)}><X className="w-3 h-3" />Cancel request</button>}
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}

function InviteList({ onSent }: { onSent: () => void }) {
  const q = useQuery<any>({ queryKey: ['sessionAlumni'], queryFn: api.getSessionAlumni });
  const [search, setSearch] = useState('');
  const [onlyHelpers, setOnlyHelpers] = useState(true);
  const [open, setOpen] = useState<number | null>(null);
  const helpLabel = useMemo(() => Object.fromEntries((q.data?.help_options || []).map((h: any) => [h.key, h.label])), [q.data]);
  if (q.isLoading) return <div className="p-10 text-center"><BouncingDots size="md" className="text-textMuted" /></div>;
  if (q.error) return <div className={`${card} p-6 text-sm text-rose-600`}>{(q.error as any).message}</div>;
  const all: any[] = q.data.alumni || [];
  const s = search.trim().toLowerCase();
  const shown = all.filter(a => (!onlyHelpers || a.offers.length) && (!s || [a.name, a.batch, a.where, a.location, a.topics, a.skills].join(' ').toLowerCase().includes(s)));
  return (
    <div className="space-y-3">
      <div className={`${card} p-3 flex flex-wrap items-center gap-3`}>
        <label className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-textMuted" aria-hidden />
          <input id="sess-search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search name, company, batch, skills or topics" aria-label="Search alumni" className={`${input} pl-8`} />
        </label>
        <label className="inline-flex items-center gap-2 text-xs text-textSecondary cursor-pointer">
          <input type="checkbox" checked={onlyHelpers} onChange={e => setOnlyHelpers(e.target.checked)} className="accent-brand-primary" />Only alumni who offered to help</label>
        <span className="text-[11px] text-textMuted tabular-nums">{shown.length} of {all.length} on the alumni portal</span>
      </div>
      {!all.length ? (
        <div className={`${card} p-8 text-center text-xs text-textSecondary`}>No alumni from your department have signed in to the alumni portal yet. Once your HOD approves their requests, they appear here.</div>
      ) : !shown.length ? (
        <div className={`${card} p-8 text-center text-xs text-textSecondary`}>No alumni match. {onlyHelpers && 'Untick "Only alumni who offered to help" to see everyone.'}</div>
      ) : (
        <div className="grid md:grid-cols-2 gap-3 items-start">
          {shown.map(a => (
            <article key={a.id} className={`${card} p-4 space-y-2 ${open === a.id ? 'md:col-span-2' : ''}`}>
              <div>
                <p className="text-sm font-black text-textPrimary">{a.name}</p>
                <p className="text-[11px] text-textSecondary">Batch {a.batch || '—'}{a.where ? ` · ${a.where}` : ''}{a.location ? ` · ${a.location}` : ''}</p>
              </div>
              {a.offers.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                  {a.offers.map((o: any) => <span key={o.key} className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-brand-primary/10 text-brand-primary">{helpLabel[o.key] || o.key}{o.mode ? ` · ${o.mode}` : ''}</span>)}
                </div>
              ) : <p className="text-[11px] text-textMuted">Has not said how they can help yet.</p>}
              {(a.topics || a.skills) && <p className="text-[11px] text-textSecondary">{a.topics && <><b>Topics:</b> {a.topics} </>}{a.skills && <><b>Skills:</b> {a.skills}</>}</p>}
              {open === a.id
                ? <InviteForm alum={a} kinds={q.data.kinds} modes={q.data.modes} onClose={() => setOpen(null)} onSent={onSent} />
                : <div className="flex justify-end"><button type="button" className={btnPrimary} onClick={() => setOpen(a.id)}><Send className="w-3 h-3" />Invite for a session</button></div>}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function InviteForm({ alum, kinds, modes, onClose, onSent }: { alum: any; kinds: { key: string; label: string }[]; modes: string[]; onClose: () => void; onSent: () => void }) {
  const qc = useQueryClient();
  const firstKind = kinds.find(k => alum.offers.some((o: any) => o.key === k.key))?.key || 'lecture';
  const offeredMode = alum.offers.find((o: any) => o.key === firstKind)?.mode;
  const [f, setF] = useState({ kind: firstKind, topic: '', session_date: '', session_time: '10:00', duration_mins: '60', mode: modes.includes(offeredMode) ? offeredMode : 'Online', audience: '', message: '' });
  const [err, setErr] = useState<string | null>(null);
  const send = useMutation({
    mutationFn: () => api.requestAlumniSession({ ...f, alumni_id: alum.id, duration_mins: Number(f.duration_mins) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['alumniSessions'] }); onSent(); },
    onError: (e: any) => setErr(e.message || 'Could not send the request'),
  });
  const id = (k: string) => `inv-${alum.id}-${k}`;
  const submit = (e: React.FormEvent) => {
    e.preventDefault(); setErr(null);
    if (f.topic.trim().length < 3) { setErr('Enter the topic of the session.'); return; }
    if (!f.session_date) { setErr('Choose the date of the session.'); return; }
    send.mutate();
  };
  return (
    <form onSubmit={submit} className="rounded-xl border border-borderLine p-3 space-y-3 bg-background/40">
      <p className="text-xs font-black text-textPrimary">Invite {alum.name}</p>
      <div className="grid sm:grid-cols-2 gap-3">
        <label className="block"><span className={lbl}>Kind of session</span>
          <select id={id('kind')} value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })} className={`${input} mt-1`}>
            {kinds.map(k => <option key={k.key} value={k.key}>{k.label}{alum.offers.some((o: any) => o.key === k.key) ? ' (offered)' : ''}</option>)}</select></label>
        <label className="block"><span className={lbl}>Topic</span>
          <input id={id('topic')} value={f.topic} maxLength={200} onChange={e => setF({ ...f, topic: e.target.value })} placeholder="e.g. Data pipelines in industry" className={`${input} mt-1`} /></label>
        <label className="block"><span className={lbl}>Date</span>
          <input id={id('date')} type="date" min={todayIso()} value={f.session_date} onChange={e => setF({ ...f, session_date: e.target.value })} className={`${input} mt-1`} /></label>
        <div className="grid grid-cols-2 gap-2">
          <label className="block"><span className={lbl}>Time</span>
            <input id={id('time')} type="time" value={f.session_time} onChange={e => setF({ ...f, session_time: e.target.value })} className={`${input} mt-1`} /></label>
          <label className="block"><span className={lbl}>Duration</span>
            <select id={id('dur')} value={f.duration_mins} onChange={e => setF({ ...f, duration_mins: e.target.value })} className={`${input} mt-1`}>
              {DURATIONS.map(m => <option key={m} value={m}>{fmtDuration(m)}</option>)}</select></label>
        </div>
        <label className="block"><span className={lbl}>Mode</span>
          <select id={id('mode')} value={f.mode} onChange={e => setF({ ...f, mode: e.target.value })} className={`${input} mt-1`}>
            {modes.map(m => <option key={m}>{m}</option>)}</select></label>
        <label className="block"><span className={lbl}>For (class, students)</span>
          <input id={id('aud')} value={f.audience} maxLength={200} onChange={e => setF({ ...f, audience: e.target.value })} placeholder="e.g. III CSE-A, 64 students" className={`${input} mt-1`} /></label>
      </div>
      <label className="block"><span className={lbl}>Message to {alum.name.split(' ')[0]} (optional)</span>
        <textarea id={id('msg')} rows={3} maxLength={1000} value={f.message} onChange={e => setF({ ...f, message: e.target.value })} className={`${input} mt-1 resize-y`}
          placeholder="What the students would like to learn, and anything they should know." /></label>
      {err && <p role="alert" className="text-xs font-bold text-rose-600">{err}</p>}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <span className="text-[11px] text-textMuted mr-auto">They see this when they sign in to the alumni portal.</span>
        <button type="button" className={btn} onClick={onClose}>Cancel</button>
        <button type="submit" className={btnPrimary} disabled={send.isPending}>{send.isPending ? <BouncingDots size="xs" /> : <Check className="w-3 h-3" />}Send request</button>
      </div>
    </form>
  );
}

export default AlumniSessionsPage;
