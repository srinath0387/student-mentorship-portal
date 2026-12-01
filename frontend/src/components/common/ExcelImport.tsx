/**
 * "Import from Excel": pick a filled department workbook, see what it would fill, then apply.
 * The file is read in the browser only. The preview is worked out against what is on the page at that moment.
 */
import React, { useRef, useState } from 'react';
import { AlertTriangle, FileSpreadsheet, Upload, X } from 'lucide-react';
import { ImportMode, ImportPreview, MAX_IMPORT_BYTES, readBook, Book, totalCells } from '../../lib/excelImport';

export function useExcelImport<F, T>(opts: {
  read: (book: Book) => F;
  preview: (file: F, mode: ImportMode) => ImportPreview<T>;
  apply: (next: T, message: string) => void;
  what: string;                 // "plan", "profile"
  btnPrimary: string; btnGhost: string;
  disabled?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [loaded, setLoaded] = useState<{ name: string; file: F } | null>(null);
  const [mode, setMode] = useState<ImportMode>('empty');
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);

  const pick = async (f: File | undefined) => {
    if (inputRef.current) inputRef.current.value = '';
    if (!f) return;
    setError(null); setLoaded(null); setMode('empty');
    if (!/\.(xlsx|xlsm|xls)$/i.test(f.name)) { setError(`${f.name} is not an Excel file. Choose the .xlsx file of your ${opts.what}.`); return; }
    if (f.size > MAX_IMPORT_BYTES) { setError(`${f.name} is larger than 5 MB. Choose the department's ${opts.what} workbook.`); return; }
    setReading(true);
    try {
      const file = opts.read(await readBook(await f.arrayBuffer()));
      setLoaded({ name: f.name, file });
    } catch {
      setError(`${f.name} could not be read. Open it in Excel, save it again as .xlsx, and try once more.`);
    } finally { setReading(false); }
  };

  const pv = loaded ? opts.preview(loaded.file, mode) : null;
  const total = pv ? totalCells(pv) : 0;
  const other = loaded && mode === 'empty' ? totalCells(opts.preview(loaded.file, 'replace')) - total : 0;

  const button = (
    <>
      <input ref={inputRef} type="file" accept=".xlsx,.xlsm,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
        className="hidden" aria-hidden tabIndex={-1} onChange={e => void pick(e.target.files?.[0])} />
      <button type="button" className={opts.btnGhost} disabled={opts.disabled || reading} onClick={() => inputRef.current?.click()}
        title={`Fill this ${opts.what} from an Excel file you already filled (the department template)`}>
        <Upload className="w-3.5 h-3.5 inline mr-1" />{reading ? 'Reading…' : 'Import from Excel'}
      </button>
    </>
  );

  const close = () => { setLoaded(null); setError(null); };
  const panel = error ? (
    <div role="alert" className="rounded-xl px-4 py-2.5 text-xs font-bold bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 flex items-start gap-2">
      <span className="flex-1">{error}</span>
      <button type="button" aria-label="Dismiss" onClick={close}><X className="w-3.5 h-3.5" /></button>
    </div>
  ) : loaded && pv ? (
    <section aria-label="Import from Excel" className="rounded-2xl border border-sky-300 bg-sky-50/60 dark:bg-sky-950/30 dark:border-sky-800 p-4 space-y-3 text-xs">
      <div className="flex items-start gap-2">
        <FileSpreadsheet className="w-4 h-4 mt-0.5 text-sky-700 dark:text-sky-300 shrink-0" aria-hidden />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-black text-textPrimary break-words">Import from {loaded.name}</p>
          <p className="text-textSecondary mt-0.5">Nothing changes until you press Import. The file stays on your computer.</p>
        </div>
        <button type="button" aria-label="Cancel import" className="p-1 text-textMuted hover:text-textPrimary" onClick={close}><X className="w-4 h-4" /></button>
      </div>

      {pv.warning && (
        <p role="alert" className="flex gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 font-bold text-amber-900 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-800">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />{pv.warning}</p>
      )}

      <fieldset className="flex flex-wrap gap-x-5 gap-y-1.5">
        <legend className="sr-only">What to fill</legend>
        <label className="flex items-center gap-1.5 font-bold text-textPrimary cursor-pointer">
          <input type="radio" name="excel-import-mode" checked={mode === 'empty'} onChange={() => setMode('empty')} />
          Fill empty cells only <span className="font-normal text-textMuted">(recommended: your entries stay)</span>
        </label>
        <label className="flex items-center gap-1.5 font-bold text-textPrimary cursor-pointer">
          <input type="radio" name="excel-import-mode" checked={mode === 'replace'} onChange={() => setMode('replace')} />
          Replace with the file's values <span className="font-normal text-textMuted">(cells the file leaves empty stay)</span>
        </label>
      </fieldset>

      {total ? (
        <ul className="flex flex-wrap gap-1.5">
          {pv.sections.map(s => (
            <li key={s.label} className="rounded-lg border border-borderLine bg-surface px-2.5 py-1 font-bold text-textPrimary">
              {s.label} <span className="tabular-nums text-textMuted">· {s.cells} cell{s.cells === 1 ? '' : 's'}</span></li>
          ))}
        </ul>
      ) : (
        <p className="font-bold text-textPrimary">
          {other > 0 ? `Every cell the file fills already has an entry here. Choose "Replace with the file's values" to use the file's ${other} different cells.`
            : `Nothing to import: this file has no ${opts.what} entries that differ from what is on this page.`}</p>
      )}
      {other > 0 && total > 0 && <p className="text-textMuted">{other} more cell{other === 1 ? '' : 's'} differ from your entries; they are kept unless you choose Replace.</p>}
      {pv.notes.length > 0 && <ul className="list-disc pl-5 space-y-0.5 text-textSecondary">{pv.notes.map(n => <li key={n}>{n}</li>)}</ul>}

      <div className="flex flex-wrap gap-2">
        <button type="button" className={opts.btnPrimary} disabled={!total} onClick={() => {
          const fresh = opts.preview(loaded.file, mode);
          const n = totalCells(fresh);
          opts.apply(fresh.next, `Imported ${n} cell${n === 1 ? '' : 's'} from ${loaded.name}: ${fresh.sections.map(s => s.label).join(', ')}. Check them; the ${opts.what} saves automatically.`);
          close();
        }}>Import {total} cell{total === 1 ? '' : 's'}</button>
        <button type="button" className={opts.btnGhost} onClick={close}>Cancel</button>
      </div>
    </section>
  ) : null;

  return { button, panel };
}
