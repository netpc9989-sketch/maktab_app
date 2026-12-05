import { useState, useSyncExternalStore } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import packageInfo from '../../package.json';
import { fa } from '../domain';
import { getLicenseStore } from '../license/instance';
import { compareVersions } from './bundle';
import { OTA_ENABLED } from './config';
import { downloadAndInstall } from './update';

const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-bold disabled:opacity-60';

/** کارت «به‌روزرسانی» در تنظیمات: دانلود با نوار پیشرفت و اعمال بدون نصب دوبارهٔ برنامه. */
export default function UpdateCard({ className, onNotice }: { className: string; onNotice: (message: string) => void }) {
  const store = getLicenseStore();
  const state = useSyncExternalStore(store.subscribe, store.getState);
  const [progress, setProgress] = useState<number | null>(null);
  const [installed, setInstalled] = useState(false);
  const [checking, setChecking] = useState(false);
  const session = state.session;
  if (!state.enabled || !session) return null;

  const current = packageInfo.version;
  const native = window.__MKO_NATIVE__ ?? current;
  const ota = session.ota;
  const otaReady = OTA_ENABLED && !!ota && compareVersions(ota.version, current) > 0 && compareVersions(native, ota.minNative) >= 0;
  const apkReady = !otaReady && !!session.latestVersion && !!session.downloadUrl && compareVersions(session.latestVersion, native) > 0;

  async function install() {
    if (!ota) return;
    setProgress(0);
    const result = await downloadAndInstall(ota.url, ota.size, setProgress);
    if (!result.ok) {
      setProgress(null);
      onNotice(result.message);
      return;
    }
    setInstalled(true);
    window.setTimeout(() => window.location.reload(), 1200);
  }

  async function check() {
    setChecking(true);
    const result = await store.refresh({ force: true });
    onNotice(result && !result.ok ? result.message : 'بررسی انجام شد.');
    setChecking(false);
  }

  return (
    <section className={className} data-testid="update-card">
      <h3 className="mb-1 font-extrabold">به‌روزرسانی برنامه</h3>
      <p className="mb-3 text-xs text-slate-500">نسخهٔ فعلی: <b dir="ltr">{current}</b></p>

      {installed ? (
        <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm font-bold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">به‌روزرسانی نصب شد. برنامه دوباره باز می‌شود…</p>
      ) : progress !== null ? (
        <div role="status" aria-label="در حال دریافت به‌روزرسانی">
          <div className="mb-1 flex justify-between text-xs text-slate-500"><span>در حال دریافت و تأیید…</span><span>{fa(Math.round(progress * 100))}٪</span></div>
          <div className="h-3 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"><div className="h-full rounded-full bg-indigo-600 transition-all" style={{ width: `${Math.round(progress * 100)}%` }} /></div>
        </div>
      ) : otaReady && ota ? (
        <div>
          <p className="text-sm font-bold">نسخهٔ <span dir="ltr">{ota.version}</span> آماده است.</p>
          {ota.notes && <p className="mt-1 whitespace-pre-line text-xs leading-6 text-slate-500">{ota.notes}</p>}
          <button data-testid="ota-install" type="button" onClick={install} className={`${button} mt-3 bg-indigo-600 text-white hover:bg-indigo-700`}><Download size={16} /> به‌روزرسانی</button>
          <p className="mt-2 text-xs text-slate-500">اطلاعات شما حفظ می‌شود و نیازی به نصب دوبارهٔ برنامه نیست.</p>
        </div>
      ) : apkReady ? (
        <div>
          <p className="text-sm font-bold">نسخهٔ جدید برنامه (<span dir="ltr">{session.latestVersion}</span>) منتشر شده است.</p>
          <p className="mt-1 text-xs text-slate-500">این نسخه باید نصب شود. فایل را دانلود و باز کنید؛ اطلاعات شما حفظ می‌شود.</p>
          <a href={session.downloadUrl} target="_blank" rel="noopener noreferrer" className={`${button} mt-3 bg-indigo-600 text-white hover:bg-indigo-700`}><Download size={16} /> دانلود نسخهٔ جدید</a>
        </div>
      ) : (
        <p className="text-sm font-bold text-emerald-700 dark:text-emerald-300">برنامه به‌روز است ✓</p>
      )}

      {progress === null && !installed && (
        <button type="button" disabled={checking} onClick={check} className={`${button} mt-3 border border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900`}>
          <RefreshCw size={16} className={checking ? 'animate-spin' : ''} /> بررسی دوباره
        </button>
      )}
    </section>
  );
}
