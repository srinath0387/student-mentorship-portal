/**
 * Teaching methods: a class is often taught more than one way ("PPT cum Demonstration"), so the method
 * is a list of ticked methods joined with " cum ", plus anything the faculty types under Other.
 */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown } from 'lucide-react';
import { TEACHING_METHODS, joinMethods, splitMethods } from './methodText';

export { TEACHING_METHODS, splitMethods, joinMethods };

interface Props {
  value: string | null | undefined;
  onChange: (v: string) => void;
  disabled?: boolean;
  options?: string[];
  className?: string;
  label?: string;
}

/** A dropdown of tick-boxes; the button shows the joined value. */
export function MethodPicker({ value, onChange, disabled, options = TEACHING_METHODS, className = '', label = 'Teaching method' }: Props) {
  const opts = options.filter(o => !/^other$/i.test(o));
  const parts = splitMethods(value, opts);
  const known = parts.filter(p => opts.includes(p));
  const other = parts.filter(p => !opts.includes(p)).join(', ');
  const [open, setOpen] = useState(false);
  // typed text is kept as typed (a trailing space or comma would be lost if read back from the value)
  const [otherText, setOtherText] = useState(other);
  const [pos, setPos] = useState<{ top: number; left: number; up: boolean } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);

  const emit = (k: string[], o: string) => onChange(joinMethods([...k, ...splitMethods(o, opts).filter(x => !k.includes(x))]));
  const toggle = (m: string) => emit(known.includes(m) ? known.filter(x => x !== m) : [...known, m], otherText);

  /** Place the list under the button (above it near the bottom of the screen) */
  const place = () => {
    if (!btn.current) return false;
    const r = btn.current.getBoundingClientRect();
    if (r.bottom < 0 || r.top > window.innerHeight) return false;
    const up = r.bottom + 330 > window.innerHeight && r.top > 330;
    setPos({ top: up ? r.top - 4 : r.bottom + 4, left: Math.max(8, Math.min(r.left, window.innerWidth - 248)), up });
    return true;
  };
  useLayoutEffect(() => { if (open) place(); }, [open]);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent | TouchEvent) => { if (!pop.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); btn.current?.focus(); } };
    // the list follows the button when the page or the table scrolls; it closes once the button is off screen
    const follow = (e: Event) => { if (!pop.current?.contains(e.target as Node) && !place()) setOpen(false); };
    document.addEventListener('mousedown', away);
    document.addEventListener('touchstart', away);
    document.addEventListener('keydown', esc);
    window.addEventListener('scroll', follow, true);
    window.addEventListener('resize', follow);
    return () => {
      document.removeEventListener('mousedown', away); document.removeEventListener('touchstart', away); document.removeEventListener('keydown', esc);
      window.removeEventListener('scroll', follow, true); window.removeEventListener('resize', follow);
    };
  }, [open]);

  return (
    <>
      <button ref={btn} type="button" disabled={disabled} aria-label={label} aria-haspopup="true" aria-expanded={open} title={value || undefined}
        onClick={() => { if (!open) setOtherText(other); setOpen(!open); }}
        className={`w-full flex items-center gap-1 text-left px-2 py-1.5 text-xs rounded-lg border border-borderLine bg-background text-textPrimary focus:outline-none focus:ring-2 focus:ring-brand-primary/30 disabled:opacity-70 ${className}`}>
        <span className={`flex-1 min-w-0 ${value ? '' : 'text-textMuted'}`}>{value || 'Choose…'}</span>
        {!disabled && <ChevronDown className="w-3 h-3 shrink-0 text-textMuted" />}
      </button>
      {open && pos && createPortal(
        <div ref={pop} role="dialog" aria-label={label}
          style={{ position: 'fixed', left: pos.left, ...(pos.up ? { bottom: window.innerHeight - pos.top } : { top: pos.top }), zIndex: 60 }}
          className="w-60 rounded-xl border border-borderLine bg-surface shadow-xl p-2 space-y-1 text-xs">
          <p className="px-1 text-[10px] font-bold text-textMuted">Tick every method you use. They join as "PPT cum Demonstration".</p>
          {opts.map(m => (
            <label key={m} className="flex items-center gap-2 px-1.5 py-1 rounded-lg hover:bg-surface-2 cursor-pointer text-textPrimary">
              <input type="checkbox" checked={known.includes(m)} onChange={() => toggle(m)} className="accent-brand-primary" />
              <span className="flex-1">{m}</span>
              {known.includes(m) && known.length > 1 && <span className="text-[9px] font-bold text-textMuted">{known.indexOf(m) + 1}</span>}
            </label>
          ))}
          <label className="block px-1.5 pt-1"><span className="text-[10px] font-bold text-textSecondary">Other</span>
            <input value={otherText} onChange={e => { setOtherText(e.target.value); emit(known, e.target.value); }} placeholder="e.g. Role play, Field visit" maxLength={60}
              className="mt-0.5 w-full px-2 py-1 rounded-lg border border-borderLine bg-background text-textPrimary focus:outline-none focus:ring-2 focus:ring-brand-primary/30" /></label>
          <div className="flex items-center justify-between gap-2 pt-1 px-1">
            <span className="text-[10px] text-textMuted truncate">{value || 'Nothing ticked'}</span>
            <button type="button" onClick={() => { setOpen(false); btn.current?.focus(); }} className="px-2.5 py-1 rounded-lg bg-brand-primary text-white font-bold">Done</button>
          </div>
        </div>, document.body)}
    </>
  );
}
