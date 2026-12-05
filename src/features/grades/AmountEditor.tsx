
import { useState, type ReactNode } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { fa, type Amount, type AmountRow, type SubjectId } from '../../domain';
import { amountText, applyLessonInput, applyPageInput, changeJuz, endJuz, juzRange, nextJuz, setToJuz } from './amount';

type Props = { subject: SubjectId; amount: Amount | undefined; onChange: (amount: Amount | undefined) => void };

const field = 'min-h-11 rounded-xl border border-slate-200 bg-white px-2 text-center text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900';
const chip = 'min-h-9 rounded-lg border border-slate-200 px-3 text-xs font-bold text-indigo-700 hover:bg-indigo-50 dark:border-slate-700 dark:text-indigo-300 dark:hover:bg-slate-800';

function Hint({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="w-full rounded-lg bg-amber-50 px-3 py-1.5 text-xs leading-6 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
      {children}
    </p>
  );
}

/* ---------- قاعده نورانی ---------- */
function NooraniEditor({ amount, onChange }: { amount: Amount | undefined; onChange: (a: Amount | undefined) => void }) {
  const [draft, setDraft] = useState({ from: String(amount?.from ?? ''), to: String(amount?.to ?? '') });
  const [hint, setHint] = useState<string | null>(null);
  const whole = amount?.kind === 'noorani' && amount.from === undefined && amount.to === undefined;

  function edit(which: 'from' | 'to', text: string) {
    setDraft((d) => ({ ...d, [which]: text }));
    const result = applyLessonInput(amount, which, text);
    setHint(result.hint);
    if (result.value !== null) onChange(result.value);
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <input aria-label="از درس" inputMode="numeric" className={`${field} w-24`} placeholder="از درس" value={draft.from} onChange={(e) => edit('from', e.target.value)} />
      <input aria-label="تا درس" inputMode="numeric" className={`${field} w-24`} placeholder="تا درس" value={draft.to} onChange={(e) => edit('to', e.target.value)} />
      <button
        type="button"
        className={`${chip} ${whole ? 'bg-indigo-50 dark:bg-slate-800' : ''}`}
        onClick={() => {
          setDraft({ from: '', to: '' });
          setHint(null);
          onChange({ kind: 'noorani' });
        }}
      >
        کل قاعده
      </button>
      {hint && <Hint>{hint}</Hint>}
    </div>
  );
}

/* ---------- یک ردیف: از جزء، تا جزء، تا صفحه ---------- */
type PageHint = { text: string; juz?: number; value: string };

function RowEditor({ row, onChange, onRemove }: { row: AmountRow; onChange: (r: AmountRow) => void; onRemove: () => void }) {
  const [draft, setDraft] = useState(String(row.toPage ?? ''));
  const [hint, setHint] = useState<PageHint | null>(null);
  const last = endJuz(row);
  const [lo, hi] = juzRange(last);

  const sync = (next: AmountRow) => {
    setDraft(String(next.toPage ?? ''));
    setHint(null);
    onChange(next);
  };

  function editPage(text: string) {
    setDraft(text);
    const result = applyPageInput(row, text);
    setHint(result.hint ? { text: result.hint, value: text, ...(result.suggestJuz !== undefined ? { juz: result.suggestJuz } : {}) } : null);
    if (result.value) onChange(result.value);
  }

  function applySuggestedJuz(h: PageHint) {
    if (h.juz === undefined) return;
    const moved = setToJuz(row, h.juz);
    sync(applyPageInput(moved, h.value).value ?? moved);
  }

  return (
    <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <label className="text-xs font-bold">
          از جزء
          <select aria-label="از جزء" className={`${field} mt-1 block w-full`} value={row.juz} onChange={(e) => sync(changeJuz(row, Number(e.target.value)))}>
            {Array.from({ length: 30 }, (_, j) => <option key={j + 1} value={j + 1}>جزء {fa(j + 1)}</option>)}
          </select>
        </label>
        <label className="text-xs font-bold">
          تا جزء
          <select aria-label="تا جزء" className={`${field} mt-1 block w-full`} value={row.toJuz ?? ''} onChange={(e) => sync(setToJuz(row, e.target.value ? Number(e.target.value) : undefined))}>
            <option value="">همین جزء</option>
            {Array.from({ length: 30 }, (_, j) => j + 1).filter((n) => n !== row.juz).map((n) => <option key={n} value={n}>جزء {fa(n)}</option>)}
          </select>
        </label>
        <label className="col-span-2 text-xs font-bold sm:col-span-1">
          تا صفحه <span className="font-normal text-slate-500">(اختیاری)</span>
          <input aria-label="تا صفحه" inputMode="numeric" className={`${field} mt-1 block w-full`} placeholder={`مثلاً ${fa(Math.round((lo + hi) / 2))}`} value={draft} onChange={(e) => editPage(e.target.value)} />
        </label>
      </div>
      <p className="mt-2 text-xs text-slate-500">صفحه‌های جزء {fa(last)}: {fa(lo)} تا {fa(hi)}</p>
      {hint && (
        <Hint>
          {hint.text}{' '}
          {hint.juz !== undefined && (
            <button type="button" className="font-extrabold underline" onClick={() => applySuggestedJuz(hint)}>
              «تا جزء» را جزء {fa(hint.juz)} کن
            </button>
          )}
        </Hint>
      )}
      <button type="button" onClick={onRemove} className="mt-2 inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs font-bold text-rose-600 hover:bg-rose-50 dark:hover:bg-slate-800">
        <Trash2 size={14} /> حذف
      </button>
    </div>
  );
}

/* ---------- روخوانی و حفظ ---------- */
function QuranEditor({ subject, amount, onChange }: Props) {
  const kind = subject === '02' ? 'reading' : 'hifz';
  const rows = amount?.kind === kind ? (amount.rows ?? []) : [];
  const commit = (next: AmountRow[]) => onChange(next.length ? { kind, rows: next } : undefined);

  if (amount?.kind === 'all-reading') {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <b className="text-sm">روخوانی کل قرآن کریم</b>
        <button type="button" className={chip} onClick={() => onChange(undefined)}>پاک‌کردن</button>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      {rows.map((row, i) => (
        <RowEditor key={`${i}-${row.juz}-${row.toJuz ?? ''}`} row={row} onChange={(r) => commit(rows.map((x, j) => (j === i ? r : x)))} onRemove={() => commit(rows.filter((_, j) => j !== i))} />
      ))}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={chip} onClick={() => commit([...rows, { juz: nextJuz(rows) }])}>
          <Plus size={14} className="ml-1 inline" /> {rows.length ? 'بازهٔ دیگر' : 'ثبت جزء'}
        </button>
        {subject === '02' && <button type="button" className={chip} onClick={() => onChange({ kind: 'all-reading' })}>روخوانی کل قرآن کریم</button>}
      </div>
    </div>
  );
}

/* ---------- تجوید و راه زندگی ---------- */
function TajweedEditor({ amount, onChange }: { amount: Amount | undefined; onChange: (a: Amount | undefined) => void }) {
  const level = amount?.kind === 'tajweed' ? amount.level : undefined;
  const lesson = amount?.kind === 'tajweed' ? (amount.lesson ?? '') : '';
  const set = (nextLevel: number | undefined, nextLesson: string) =>
    onChange(nextLevel === undefined && !nextLesson ? undefined : { kind: 'tajweed', ...(nextLevel !== undefined ? { level: nextLevel } : {}), ...(nextLesson ? { lesson: nextLesson } : {}) });
  return (
    <div className="flex flex-wrap gap-2">
      <select aria-label="سطح تجوید" className={field} value={level ?? ''} onChange={(e) => set(e.target.value ? Number(e.target.value) : undefined, lesson)}>
        <option value="">سطح</option>
        {Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>سطح {fa(i + 1)}</option>)}
      </select>
      <input aria-label="درس تجوید" className={`${field} w-36`} placeholder="درس (اختیاری)" value={lesson} onChange={(e) => set(level, e.target.value)} />
    </div>
  );
}

function BookEditor({ amount, onChange }: { amount: Amount | undefined; onChange: (a: Amount | undefined) => void }) {
  const book = amount?.kind === 'book' ? amount.book : undefined;
  const lesson = amount?.kind === 'book' ? (amount.lesson ?? '') : '';
  const set = (nextBook: number | undefined, nextLesson: string) =>
    onChange(nextBook === undefined && !nextLesson ? undefined : { kind: 'book', ...(nextBook !== undefined ? { book: nextBook } : {}), ...(nextLesson ? { lesson: nextLesson } : {}) });
  return (
    <div className="flex flex-wrap gap-2">
      <select aria-label="جلد راه زندگی" className={field} value={book ?? ''} onChange={(e) => set(e.target.value ? Number(e.target.value) : undefined, lesson)}>
        <option value="">جلد</option>
        {Array.from({ length: 9 }, (_, i) => <option key={i + 1} value={i + 1}>جلد {fa(i + 1)}</option>)}
      </select>
      <input aria-label="درس راه زندگی" className={`${field} w-36`} placeholder="درس (اختیاری)" value={lesson} onChange={(e) => set(book, e.target.value)} />
    </div>
  );
}

/** ویرایشگر «مقدار درس» با پیش‌نمایش همان چیزی که در کارنامه چاپ می‌شود. */
export default function AmountEditor({ subject, amount, onChange }: Props) {
  if (subject === '05') return null;
  const preview = amountText(amount, subject).split('\n').join(' ، ');
  return (
    <div className="space-y-2" data-testid={`amount-${subject}`}>
      {amount?.kind === 'legacy' && <p className="text-xs text-slate-500">مقدار قبلی: {amount.legacyText} (با ثبت مقدار تازه جایگزین می‌شود)</p>}
      {subject === '01' && <NooraniEditor amount={amount} onChange={onChange} />}
      {(subject === '02' || subject === '03') && <QuranEditor subject={subject} amount={amount} onChange={onChange} />}
      {subject === '06' && <TajweedEditor amount={amount} onChange={onChange} />}
      {subject === '04' && <BookEditor amount={amount} onChange={onChange} />}
      <p className="text-xs text-slate-500">
        در کارنامه: <b className={amount ? 'text-slate-800 dark:text-slate-100' : ''}>{amount ? preview : 'ثبت نشده'}</b>
      </p>
    </div>
  );
}
