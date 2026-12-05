import { useState, useSyncExternalStore } from 'react';
import { RefreshCw } from 'lucide-react';
import { fa, gregorianToJalali } from '../domain';
import { getLicenseStore } from './instance';

const toFa = (text: string): string => text.replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.charAt(Number(d)));
const two = (n: number): string => String(n).padStart(2, '0');

function jalaliFromDate(date: Date): string {
  const [y, m, d] = gregorianToJalali(date.getFullYear(), date.getMonth() + 1, date.getDate());
  return toFa(`${y}/${two(m)}/${two(d)}`);
}

function jalaliFromYmd(ymd: string | null): string {
  if (!ymd) return 'بدون محدودیت';
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return '—';
  return jalaliFromDate(new Date(y, m - 1, d));
}

const secondary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800';

/** کارت «حساب و اشتراک» در تنظیمات؛ فقط وقتی کنترل اشتراک فعال و کاربر وارد شده باشد دیده می‌شود. */
export default function AccountCard({ className, onNotice }: { className: string; onNotice: (message: string) => void }) {
  const store = getLicenseStore();
  const state = useSyncExternalStore(store.subscribe, store.getState);
  const [busy, setBusy] = useState(false);
  const session = state.session;
  if (!state.enabled || !session) return null;
  const left = state.gate.kind === 'ok' ? state.gate.daysLeft : null;

  async function checkAndSync() {
    setBusy(true);
    const refreshed = await store.refresh({ force: true });
    if (refreshed && !refreshed.ok) {
      onNotice(refreshed.message);
    } else {
      const synced = await store.syncNow();
      onNotice(synced.ok ? 'اشتراک تأیید شد و آمار برای دفتر شهرستان ارسال شد.' : synced.message);
    }
    setBusy(false);
  }

  const row = 'flex items-start justify-between gap-3 border-t border-slate-100 py-2 text-sm first:border-t-0 dark:border-slate-800';
  return (
    <section className={className} data-testid="account-card">
      <h3 className="mb-3 font-extrabold">حساب و اشتراک</h3>
      <div>
        <div className={row}><span className="text-slate-500">مکتب</span><b className="text-left">{session.schoolName}</b></div>
        <div className={row}><span className="text-slate-500">شهرستان</span><b className="text-left">{session.cityName}</b></div>
        <div className={row}><span className="text-slate-500">نام کاربری</span><b dir="ltr">{session.username}</b></div>
        <div className={row}><span className="text-slate-500">تعداد مکتب مجاز</span><b>{fa(session.maxMaktabs)}</b></div>
        <div className={row}>
          <span className="text-slate-500">پایان اشتراک</span>
          <b className="text-left">{jalaliFromYmd(session.expiresAt)}{left !== null ? ` (${fa(left)} روز مانده)` : ''}</b>
        </div>
        <div className={row}><span className="text-slate-500">آخرین تأیید آنلاین</span><b>{jalaliFromDate(new Date(session.lastVerifiedAt))}</b></div>
        <div className={row}>
          <span className="text-slate-500">آخرین ارسال آمار</span>
          <b>{session.lastSyncAt ? jalaliFromDate(new Date(session.lastSyncAt)) : 'هنوز ارسال نشده'}</b>
        </div>
      </div>
      <p className="mt-3 text-xs leading-6 text-slate-500">
        اطلاعات قرآن‌آموزان فقط روی همین گوشی می‌ماند. فقط آمار خلاصه (تعداد، معدل، قبول و مردود) برای دفتر شهرستان فرستاده می‌شود و برنامه بدون اینترنت هم کار می‌کند.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button data-testid="license-sync" className={secondary} type="button" disabled={busy} onClick={checkAndSync}>
          <RefreshCw size={16} className={busy ? 'animate-spin' : ''} /> بررسی اشتراک و ارسال آمار
        </button>
        <button
          className={secondary}
          type="button"
          onClick={() => {
            if (window.confirm('از حساب خارج شوید؟ اطلاعات مکتب روی همین گوشی می‌ماند، ولی برای استفادهٔ دوباره باید وارد شوید.')) store.logout();
          }}
        >
          خروج از حساب
        </button>
      </div>
    </section>
  );
}
