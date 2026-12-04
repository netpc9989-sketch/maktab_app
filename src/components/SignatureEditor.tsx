import { PenLine } from 'lucide-react';
import type { Signature } from '../domain';

type Props = { value: Signature; onChange: (next: Signature) => void; className?: string };

/** Editable signature line printed at the bottom of the student list and the report card. */
export default function SignatureEditor({ value, onChange, className = '' }: Props) {
  const input = 'mt-1 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950';
  return (
    <div className={`rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 ${className}`} data-testid="signature-editor">
      <h3 className="mb-1 flex items-center gap-2 font-extrabold"><PenLine size={17} /> امضای پایین برگه</h3>
      <p className="mb-3 text-xs leading-6 text-slate-500">عنوان و نام امضاکننده در پایین فهرست، کارنامه و Excel چاپ می‌شود. برای نمونه: مسئول شهرستان، مسئول بخش، مسئول دفتر امور مکاتب.</p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <label className="block text-sm font-bold">عنوان امضا
          <input data-testid="signature-title" value={value.title} maxLength={60} onChange={(event) => onChange({ ...value, title: event.target.value })} placeholder="مسئول شهرستان/بخش" className={input} />
        </label>
        <label className="block text-sm font-bold">نام و نام خانوادگی (اختیاری)
          <input data-testid="signature-name" value={value.name} maxLength={60} onChange={(event) => onChange({ ...value, name: event.target.value })} placeholder="مثلاً: محمد رضایی" className={input} />
        </label>
      </div>
    </div>
  );
}
