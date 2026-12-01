/**
 * Alumni sign-in and sign-up (public). Alumni use a personal email, because the college email ends after
 * graduation. A new account waits for the HOD of the alum's department to approve it.
 */
import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, GraduationCap } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useLandingTheme } from '../../lib/pageTheme';
import { VALID_DEPARTMENT_NAMES } from '../../lib/validation/auth';
import { BouncingDots } from '../../components/common/BouncingDots';

const input = 'w-full px-3.5 py-2.5 rounded-xl neu-inset border border-transparent text-slate-800 text-sm placeholder-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/50';
const label = 'text-xs font-bold text-slate-600';

export const AlumniLoginPage: React.FC = () => {
  useLandingTheme();
  const navigate = useNavigate();
  const { login, registerSession } = useAuth();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [show, setShow] = useState(false);
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [f, setF] = useState({ roll_number: '', name: '', email: '', phone: '', department: '', batch: '', password: '', confirm: '' });

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(null);
    if (!email.trim() || !password) { setErr('Enter your email and password.'); return; }
    setBusy(true);
    try {
      const r = await api.alumniLogin(email.trim(), password);
      login(r.alumni.email, 'alumni', r.alumni.roll_number, r.alumni.name, r.token, r.alumni.department);
      await registerSession(r.alumni.email, 'alumni');
      navigate('/alumni/home');
    } catch (e: any) { setErr(e?.message || 'Sign-in failed. Please try again.'); } finally { setBusy(false); }
  };

  const signUp = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(null);
    if (f.password !== f.confirm) { setErr('The two passwords do not match.'); return; }
    setBusy(true);
    try {
      const { confirm: _c, ...body } = f;
      const r = await api.alumniRegister(body);
      setSent(r.message);
    } catch (e: any) { setErr(e?.message || 'Could not send your request. Please try again.'); } finally { setBusy(false); }
  };
  const fld = (k: keyof typeof f, text: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="block"><span className={label}>{text}</span>
      <input id={`alumni-${k}`} value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })} className={`${input} mt-1`} {...props} /></label>
  );

  return (
    <div className="neu-page min-h-screen flex items-center justify-center px-4 py-8 text-slate-700">
      <div className="w-full max-w-md neu-raised rounded-[28px] p-6 sm:p-8 space-y-5">
        <div className="flex items-start gap-3">
          <Link to="/" aria-label="Back to sign-in options" className="p-2 -ml-2 rounded-xl text-slate-500 hover:text-slate-800"><ArrowLeft className="w-4 h-4" /></Link>
          <div className="flex-1 text-center pr-6 space-y-1">
            <GraduationCap className="w-8 h-8 mx-auto text-brand-primary" aria-hidden />
            <h1 className="text-xl font-black text-slate-800">RGMCET Alumni</h1>
            <p className="text-xs text-slate-500">Stay connected with your department: keep your career up to date and help the students who follow you.</p>
          </div>
        </div>

        {sent ? (
          <div role="status" className="text-center space-y-3 py-4">
            <CheckCircle2 className="w-10 h-10 mx-auto text-emerald-600" aria-hidden />
            <p className="text-sm font-bold text-slate-800">Request sent</p>
            <p className="text-xs text-slate-600">{sent}</p>
            <button type="button" className="text-xs font-bold text-brand-primary" onClick={() => { setSent(null); setMode('signin'); setEmail(f.email); }}>Back to sign in</button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl neu-inset" role="tablist">
              {(['signin', 'signup'] as const).map(m => (
                <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => { setMode(m); setErr(null); }}
                  className={`py-2 rounded-xl text-xs font-black transition-colors ${mode === m ? 'bg-brand-primary text-white shadow' : 'text-slate-600'}`}>
                  {m === 'signin' ? 'Sign in' : 'Request access'}</button>
              ))}
            </div>
            {err && <div role="alert" className="p-3 rounded-xl bg-red-50 text-red-700 text-xs font-semibold">{err}</div>}

            {mode === 'signin' ? (
              <form onSubmit={signIn} className="space-y-3">
                <label className="block"><span className={label}>Personal email</span>
                  <input id="alumni-signin-email" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} className={`${input} mt-1`} placeholder="you@gmail.com" /></label>
                <label className="block"><span className={label}>Password</span>
                  <span className="relative block mt-1">
                    <input id="alumni-signin-password" type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} className={`${input} pr-10`} />
                    <button type="button" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">{show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button>
                  </span></label>
                <button type="submit" disabled={busy} className="w-full py-3 rounded-xl bg-brand-primary text-white font-black text-sm neu-accent inline-flex items-center justify-center gap-2 disabled:opacity-60">
                  {busy && <BouncingDots size="sm" />}Sign in</button>
                <p className="text-[11px] text-slate-500 text-center">Forgot your password? Ask your HOD or the department office to reset it.</p>
              </form>
            ) : (
              <form onSubmit={signUp} className="space-y-3">
                <p className="text-[11px] text-slate-500">Your HOD checks every request against the college records before you can sign in.</p>
                <div className="grid grid-cols-2 gap-3">
                  {fld('roll_number', 'Roll number', { placeholder: '19091A0501', autoCapitalize: 'characters', required: true })}
                  {fld('batch', 'Batch', { placeholder: '2019-2023' })}
                </div>
                {fld('name', 'Full name', { autoComplete: 'name', required: true })}
                {fld('email', 'Personal email', { type: 'email', autoComplete: 'email', placeholder: 'you@gmail.com', required: true })}
                <div className="grid grid-cols-2 gap-3">
                  {fld('phone', 'Phone (optional)', { type: 'tel', autoComplete: 'tel' })}
                  <label className="block"><span className={label}>Department</span>
                    <select id="alumni-department" value={f.department} onChange={e => setF({ ...f, department: e.target.value })} className={`${input} mt-1`}>
                      <option value="">From my roll number</option>{VALID_DEPARTMENT_NAMES.map(d => <option key={d}>{d}</option>)}</select></label>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {fld('password', 'Password', { type: 'password', autoComplete: 'new-password', required: true })}
                  {fld('confirm', 'Confirm password', { type: 'password', autoComplete: 'new-password', required: true })}
                </div>
                <p className="text-[11px] text-slate-500">At least 8 characters, with letters and numbers.</p>
                <button type="submit" disabled={busy} className="w-full py-3 rounded-xl bg-brand-primary text-white font-black text-sm neu-accent inline-flex items-center justify-center gap-2 disabled:opacity-60">
                  {busy && <BouncingDots size="sm" />}Send request to my HOD</button>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default AlumniLoginPage;
