import { useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, FolderOpen, Share2, X } from 'lucide-react';
import { FILE_SAVED_EVENT, openSavedFile, shareSavedFile, type SaveResult } from '../lib/platform';

/** Tells the user exactly where an exported file went and offers to open or share it. */
export default function SavedFileHost() {
  const [result, setResult] = useState<SaveResult | null>(null);
  const [problem, setProblem] = useState('');

  useEffect(() => {
    const handler = (event: Event) => { setProblem(''); setResult((event as CustomEvent<SaveResult>).detail); };
    window.addEventListener(FILE_SAVED_EVENT, handler);
    return () => window.removeEventListener(FILE_SAVED_EVENT, handler);
  }, []);
  useEffect(() => {
    if (!result) return;
    const timer = window.setTimeout(() => setResult(null), result.uri ? 20000 : 9000);
    return () => window.clearTimeout(timer);
  }, [result]);

  if (!result) return null;
  const run = async (action: () => Promise<void>) => {
    try { setProblem(''); await action(); } catch (error) { setProblem(error instanceof Error ? error.message : 'انجام این کار ممکن نشد.'); }
  };
  return (
    <div role="status" data-testid="saved-file-card" className="saved-card fixed inset-x-3 bottom-24 z-[60] mx-auto max-w-md rounded-2xl p-4 lg:bottom-6">
      <div className="flex items-start gap-3">
        <CheckCircle2 className="saved-card-icon mt-0.5 shrink-0" size={22} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-extrabold">فایل ذخیره شد</p>
          <p className="mt-1 break-words text-xs leading-6 opacity-90" dir="auto">{result.fileName}</p>
          <p className="mt-1 flex items-start gap-1 text-xs leading-6 opacity-90"><FolderOpen size={14} className="mt-1 shrink-0" /><span className="min-w-0 break-words">{result.location}</span></p>
        </div>
        <button type="button" aria-label="بستن" onClick={() => setResult(null)} className="saved-card-close grid size-9 shrink-0 place-items-center rounded-lg"><X size={16} /></button>
      </div>
      {result.uri && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" data-testid="saved-file-open" onClick={() => void run(() => openSavedFile(result))} className="saved-card-btn inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-xl px-3 text-sm font-bold"><ExternalLink size={16} /> باز کردن</button>
          <button type="button" data-testid="saved-file-share" onClick={() => void run(() => shareSavedFile(result))} className="saved-card-btn inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-xl px-3 text-sm font-bold"><Share2 size={16} /> ارسال / اشتراک</button>
        </div>
      )}
      {problem && <p role="alert" className="mt-2 text-xs leading-6">{problem}</p>}
    </div>
  );
}
