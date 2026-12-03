/**
 * Import the master subject catalog from a filled Excel workbook.
 * The browser reads every sheet as plain cells; the server finds the header row, reads each line and
 * answers with a preview (new / updated / already there / problems). Nothing is saved until "Add".
 */
import React, { useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import { AlertTriangle, Download, FileSpreadsheet, Upload, X } from 'lucide-react';
import { api } from '../../../lib/api';
import { BouncingDots } from '../../../components/common/BouncingDots';

const CLASSES = ['1-1', '1-2', '2-1', '2-2', '3-1', '3-2', '4-1', '4-2'];
const field = 'px-3 py-2 text-xs rounded-xl border border-borderLine bg-background focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/40';
const STATUS: Record<string, { text: string; cls: string }> = {
  new: { text: 'New', cls: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' },
  update: { text: 'Update', cls: 'bg-amber-500/10 text-amber-800 dark:text-amber-300' },
  same: { text: 'Already there', cls: 'bg-slate-500/10 text-textMuted' },
};

type Sheet = { name: string; cells: unknown[][] };

/** Every sheet as rows of display text; line numbers match Excel's row numbers */
function readWorkbook(buf: ArrayBuffer): Sheet[] {
  const wb = XLSX.read(buf, { type: 'array' });
  return wb.SheetNames.slice(0, 20).map(name => {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, raw: false, defval: '', blankrows: true, range: 0 });
    return { name, cells: rows.slice(0, 1200).map(r => (Array.isArray(r) ? r.slice(0, 30) : [])) };
  });
}

export function SubjectImport({ isSuperAdmin, userDept, departments, onDone }: {
  isSuperAdmin: boolean; userDept: string; departments: string[]; onDone: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState('');
  const [sheets, setSheets] = useState<Sheet[] | null>(null);
  const [defClass, setDefClass] = useState('');
  const [defReg, setDefReg] = useState('R22');
  const [defDept, setDefDept] = useState(isSuperAdmin ? '' : userDept);
  const [preview, setPreview] = useState<any>(null);
  const [busy, setBusy] = useState<'' | 'reading' | 'saving'>('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const defaults = (o: Partial<{ c: string; r: string; d: string }> = {}) => ({
    semester_label: (o.c ?? defClass) || undefined, regulation: (o.r ?? defReg).trim() || undefined, department: isSuperAdmin ? ((o.d ?? defDept) || undefined) : undefined,
  });

  const runPreview = async (sh: Sheet[], o?: Partial<{ c: string; r: string; d: string }>) => {
    setBusy('reading'); setMsg(null);
    try { setPreview(await api.importMasterSubjects({ sheets: sh, defaults: defaults(o), dry_run: true })); }
    catch (e: any) { setPreview(null); setMsg({ ok: false, text: e.message || 'Could not read the file.' }); }
    finally { setBusy(''); }
  };

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) { setMsg({ ok: false, text: 'The file is larger than 5 MB. Keep only the subject sheets and try again.' }); return; }
    setFileName(f.name); setPreview(null); setMsg(null); setBusy('reading');
    let sh: Sheet[];
    try { sh = readWorkbook(await f.arrayBuffer()); }
    catch { setBusy(''); setSheets(null); setMsg({ ok: false, text: 'This file could not be opened. Save it as .xlsx and try again.' }); return; }
    setSheets(sh);
    runPreview(sh);
  };

  const change = (o: Partial<{ c: string; r: string; d: string }>) => {
    if (o.c !== undefined) setDefClass(o.c);
    if (o.r !== undefined) setDefReg(o.r);
    if (o.d !== undefined) setDefDept(o.d);
  };
  const refresh = (o: Partial<{ c: string; r: string; d: string }>) => { change(o); if (sheets) runPreview(sheets, o); };

  const save = async () => {
    if (!sheets) return;
    setBusy('saving');
    try {
      const r = await api.importMasterSubjects({ sheets, defaults: defaults() });
      setMsg({ ok: true, text: r.message });
      setPreview(null); setSheets(null); setFileName('');
      onDone();
    } catch (e: any) { setMsg({ ok: false, text: e.message || 'Could not add the subjects.' }); }
    finally { setBusy(''); }
  };

  const cancel = () => { setPreview(null); setSheets(null); setFileName(''); setMsg(null); };

  const template = () => {
    const head = ['Class', 'Subject Code', 'Subject Title', 'Short Name', 'Type', 'Regulation', ...(isSuperAdmin ? ['Department'] : [])];
    const ex = (r: string[]) => (isSuperAdmin ? [...r, userDept && userDept !== 'CSE' ? userDept : 'CSE'] : r);
    const ws = XLSX.utils.aoa_to_sheet([head,
      ex(['1-1', '23A0001', 'Linear Algebra & Calculus', 'LAC', 'Theory', 'R22']),
      ex(['1-1', '23A0502', 'Python Programming Lab', 'PP Lab', 'Lab', 'R22']),
      ex(['2-1', '23A3201', 'Data Structures', 'DS', 'Theory', 'R22']),
    ]);
    ws['!cols'] = head.map((_, i) => ({ wch: [8, 14, 34, 12, 9, 11, 20][i] }));
    // Class as text, so Excel does not turn "1-1" into a date
    for (let r = 1; r <= 3; r++) { const c = ws[XLSX.utils.encode_cell({ r, c: 0 })]; if (c) { c.t = 's'; c.z = '@'; } }
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Subjects');
    XLSX.writeFile(wb, 'master_subjects_template.xlsx');
  };

  const c = preview?.counts;
  const toSave = c ? c.new + c.update : 0;
  const problems = [...(preview?.problems || []), ...(preview?.duplicates || [])];

  return (
    <section className="bg-surface border border-borderLine rounded-2xl p-4 space-y-3" aria-labelledby="subj-import-h">
      <div className="flex flex-wrap items-start gap-3">
        <div className="flex-1 min-w-[240px]">
          <h3 id="subj-import-h" className="text-sm font-bold text-textPrimary flex items-center gap-1.5"><FileSpreadsheet className="w-4 h-4 text-brand-primary" />Import from Excel</h3>
          <p className="text-[11px] text-textSecondary mt-0.5">
            Columns: <b>Class</b>, <b>Subject Code</b>, <b>Subject Title</b>, Short Name, Type (Theory / Lab), Regulation{isSuperAdmin ? ', Department' : ''}.
            A title block above the table is fine, and so is one sheet per class named like “3-1”. You see a preview before anything is added.
            {!isSuperAdmin && <> Every subject goes to <b>{userDept}</b>.</>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={template} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-borderLine text-xs font-bold text-textSecondary hover:bg-surface-2">
            <Download className="w-3.5 h-3.5" />Template
          </button>
          <button type="button" onClick={() => fileRef.current?.click()} disabled={!!busy} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-brand-primary text-white text-xs font-bold hover:opacity-90 disabled:opacity-50">
            <Upload className="w-3.5 h-3.5" />Choose Excel file
          </button>
          <input ref={fileRef} id="subj-import-file" type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={onFile} />
        </div>
      </div>

      {msg && <div role="status" className={`rounded-xl px-3 py-2 text-xs font-bold ${msg.ok ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300' : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'}`}>{msg.text}</div>}
      {busy === 'reading' && <div className="flex items-center gap-2 text-xs text-textSecondary"><BouncingDots size="xs" className="text-brand-primary" />Reading {fileName}…</div>}

      {sheets && (preview || busy !== 'reading') && (
        <div className="space-y-3 border-t border-borderLine pt-3">
          <div className="flex flex-wrap items-end gap-3">
            <p className="text-xs font-bold text-textPrimary mr-auto break-all">{fileName}</p>
            <label className="flex flex-col gap-1 text-[11px] font-bold text-textSecondary">Class for rows without one
              <select id="subj-import-class" value={defClass} onChange={e => refresh({ c: e.target.value })} className={`${field} font-semibold`}>
                <option value="">None (row is left out)</option>{CLASSES.map(x => <option key={x}>{x}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-[11px] font-bold text-textSecondary">Regulation for rows without one
              <input id="subj-import-reg" value={defReg} maxLength={50} onChange={e => change({ r: e.target.value })} onBlur={e => refresh({ r: e.target.value })} className={`${field} w-28`} />
            </label>
            {isSuperAdmin && (
              <label className="flex flex-col gap-1 text-[11px] font-bold text-textSecondary">Department for rows without one
                <select id="subj-import-dept" value={defDept} onChange={e => refresh({ d: e.target.value })} className={`${field} font-semibold`}>
                  <option value="">None (row is left out)</option>{departments.map(d => <option key={d}>{d}</option>)}
                </select>
              </label>
            )}
          </div>

          {c && (
            <>
              <div className="flex flex-wrap gap-2 text-[11px] font-bold">
                <span className={`px-2.5 py-1 rounded-full ${STATUS.new.cls}`}>{c.new} new</span>
                <span className={`px-2.5 py-1 rounded-full ${STATUS.update.cls}`}>{c.update} to update</span>
                <span className={`px-2.5 py-1 rounded-full ${STATUS.same.cls}`}>{c.same} already there</span>
                {problems.length > 0 && <span className="px-2.5 py-1 rounded-full bg-rose-500/10 text-rose-700 dark:text-rose-300">{c.problems} left out{c.duplicates ? ` · ${c.duplicates} repeated` : ''}</span>}
                {preview.too_many && <span className="px-2.5 py-1 rounded-full bg-rose-500/10 text-rose-700 dark:text-rose-300">Only the first 1000 subjects are read</span>}
              </div>

              {problems.length > 0 && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-3 space-y-1.5">
                  <p className="text-xs font-bold text-textPrimary flex items-center gap-1.5"><AlertTriangle className="w-3.5 h-3.5 text-rose-600" />Fix these lines in the file and choose it again, or add them by hand</p>
                  <ul className="text-[11px] text-textSecondary space-y-0.5 max-h-40 overflow-y-auto">
                    {problems.map((p: any, i: number) => (
                      <li key={i}><span className="font-mono text-textMuted">{p.sheet} · line {p.line}</span> {p.code || p.title ? <b className="text-textPrimary">{[p.code, p.title].filter(Boolean).join(' · ')}</b> : null} — {p.problem}</li>
                    ))}
                  </ul>
                </div>
              )}
              {preview.skipped_sheets?.length > 0 && <p className="text-[11px] text-textMuted">Sheets without a subject table were skipped: {preview.skipped_sheets.join(', ')}.</p>}

              {preview.rows.length > 0 && (
                <div className="overflow-auto max-h-80 border border-borderLine rounded-xl">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-surface-2 font-bold text-textSecondary uppercase text-[10px] sticky top-0">
                      <tr><th className="px-3 py-2">Status</th><th className="px-3 py-2">Class</th>{isSuperAdmin && <th className="px-3 py-2">Dept</th>}<th className="px-3 py-2">Code</th><th className="px-3 py-2">Title</th><th className="px-3 py-2">Short</th><th className="px-3 py-2">Type</th><th className="px-3 py-2">Reg</th></tr>
                    </thead>
                    <tbody className="divide-y divide-borderLine">
                      {preview.rows.map((r: any) => (
                        <tr key={`${r.sheet}-${r.line}`}>
                          <td className="px-3 py-1.5 whitespace-nowrap"><span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${STATUS[r.status].cls}`}>{STATUS[r.status].text}</span>{r.status === 'update' && <span className="ml-1 text-[10px] text-textMuted">{r.changes.join(', ')}</span>}</td>
                          <td className="px-3 py-1.5 font-bold">{r.semester_label}</td>
                          {isSuperAdmin && <td className="px-3 py-1.5">{r.department}</td>}
                          <td className="px-3 py-1.5 font-mono">{r.subject_code}</td>
                          <td className="px-3 py-1.5 font-bold">{r.subject_name}</td>
                          <td className="px-3 py-1.5 text-textSecondary">{r.short_name}</td>
                          <td className="px-3 py-1.5">{r.subject_type}</td>
                          <td className="px-3 py-1.5 text-textSecondary">{r.regulation}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" onClick={cancel} disabled={busy === 'saving'} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-borderLine text-xs font-bold text-textSecondary hover:bg-surface-2"><X className="w-3.5 h-3.5" />Cancel</button>
            <button type="button" onClick={save} disabled={!!busy || !toSave} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-primary text-white text-xs font-bold hover:opacity-90 disabled:opacity-50">
              {busy === 'saving' ? <BouncingDots size="xs" /> : <Upload className="w-3.5 h-3.5" />}
              {!c ? 'Add subjects' : toSave === 0 ? 'Nothing new to add' : [c.new && `Add ${c.new} subject${c.new === 1 ? '' : 's'}`, c.update && `update ${c.update}`].filter(Boolean).join(', ').replace(/^./, (x: string) => x.toUpperCase())}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
