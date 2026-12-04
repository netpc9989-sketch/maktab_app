import { useState, type FormEvent, type ReactNode } from 'react';
import { Eye, EyeOff, KeyRound, Lock, RefreshCw, WifiOff } from 'lucide-react';
import Logo from '../components/Logo';
import type { LicenseStore } from './store';
import type { Session } from './gate';

const input = 'min-h-12 w-full rounded-xl border border-slate-200 bg-white px-3 text-base outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white';
const primary = 'inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-base font-bold text-white hover:bg-indigo-700 disabled:opacity-60';
const secondary = 'inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-base font-bold hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800';

function Shell({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <div dir="rtl" className="grid min-h-screen place-items-center bg-[#f6f7fb] px-4 py-8 text-slate-800 dark:bg-slate-950 dark:text-slate-100">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-5 flex flex-col items-center gap-3 text-center">
          <Logo size={56} />
          <div>
            <h1 className="text-xl font-extrabold">{title}</h1>
            {subtitle && <p className="mt-1 text-sm leading-7 text-slate-500 dark:text-slate-400">{subtitle}</p>}
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}

function ErrorLine({ message }: { message: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="mb-3 rounded-xl bg-rose-50 px-3 py-2 text-sm font-bold leading-7 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
      {message}
    </p>
  );
}

export function LoginScreen({ store }: { store: LicenseStore }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    let result = await store.login(username, password);
    if (!result.ok && result.code === 'owner_mismatch') {
      if (window.confirm(result.message)) result = await store.login(username, password, true);
      else result = { ok: false, code: 'cancelled', message: '' };
    }
    if (!result.ok) setError(result.message);
    setBusy(false);
  }

  return (
    <Shell title="ورود به مدیریت مکاتب" subtitle="نام کاربری و رمز عبور را دفتر امور مکاتب شهرستان به شما می‌دهد.">
      <form onSubmit={submit} autoComplete="off">
        <ErrorLine message={error} />
        <label className="mb-3 block text-sm font-bold">
          نام کاربری
          <input data-testid="license-username" dir="ltr" className={`${input} mt-1 text-left`} value={username} onChange={(e) => setUsername(e.target.value)} autoCapitalize="off" autoCorrect="off" spellCheck={false} required />
        </label>
        <label className="mb-4 block text-sm font-bold">
          رمز عبور
          <span className="relative mt-1 block">
            <input data-testid="license-password" dir="ltr" type={show ? 'text' : 'password'} className={`${input} text-left`} value={password} onChange={(e) => setPassword(e.target.value)} required />
            <button type="button" aria-label={show ? 'پنهان‌کردن رمز' : 'نمایش رمز'} onClick={() => setShow((v) => !v)} className="absolute inset-y-0 left-2 grid w-10 place-items-center text-slate-500">
              {show ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </span>
        </label>
        <button data-testid="license-login" className={primary} type="submit" disabled={busy}>
          <Lock size={18} /> {busy ? 'در حال ورود…' : 'ورود'}
        </button>
        <p className="mt-4 text-center text-xs leading-6 text-slate-500 dark:text-slate-400">
          ورود اول به اینترنت نیاز دارد؛ بعد از آن برنامه بدون اینترنت کار می‌کند.
        </p>
      </form>
    </Shell>
  );
}

export function ChangePasswordScreen({ store, session }: { store: LicenseStore; session: Session }) {
  const [oldPassword, setOldPassword] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    if (next.length < 8) return setError('رمز جدید باید حداقل ۸ نویسه باشد.');
    if (next !== again) return setError('تکرار رمز جدید با آن یکسان نیست.');
    setBusy(true);
    const result = await store.changePassword(oldPassword, next);
    if (!result.ok) setError(result.message);
    setBusy(false);
  }

  return (
    <Shell title="رمز دلخواه خود را بگذارید" subtitle={`${session.schoolName} · رمز فعلی موقت است؛ برای ادامه یک رمز تازه انتخاب کنید.`}>
      <form onSubmit={submit} autoComplete="off">
        <ErrorLine message={error} />
        <label className="mb-3 block text-sm font-bold">
          رمز موقت فعلی
          <input dir="ltr" type="password" className={`${input} mt-1 text-left`} value={oldPassword} onChange={(e) => setOldPassword(e.target.value)} required />
        </label>
        <label className="mb-3 block text-sm font-bold">
          رمز جدید <span className="font-normal text-slate-500">(حداقل ۸ نویسه)</span>
          <input data-testid="license-new-password" dir="ltr" type="password" className={`${input} mt-1 text-left`} value={next} onChange={(e) => setNext(e.target.value)} required minLength={8} />
        </label>
        <label className="mb-4 block text-sm font-bold">
          تکرار رمز جدید
          <input dir="ltr" type="password" className={`${input} mt-1 text-left`} value={again} onChange={(e) => setAgain(e.target.value)} required minLength={8} />
        </label>
        <button className={primary} type="submit" disabled={busy}>
          <KeyRound size={18} /> {busy ? 'در حال ذخیره…' : 'ذخیره و ادامه'}
        </button>
      </form>
    </Shell>
  );
}

/** صفحهٔ قفل: اشتراک تمام شده، حساب تعلیق شده یا لازم است یک‌بار آنلاین تأیید شود. */
export function BlockedScreen({ store, session, kind, message }: { store: LicenseStore; session: Session; kind: 'locked' | 'needs-online'; message: string }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  async function retry() {
    setBusy(true);
    setNote('');
    const result = await store.refresh({ force: true });
    if (result && !result.ok) setNote(result.message);
    setBusy(false);
  }

  const online = kind === 'needs-online';
  return (
    <Shell title={online ? 'تأیید اشتراک لازم است' : 'دسترسی بسته است'} subtitle={session.schoolName}>
      <div className="mb-4 flex items-start gap-3 rounded-2xl bg-amber-50 p-4 text-sm leading-7 text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
        {online ? <WifiOff className="mt-1 shrink-0" size={20} /> : <Lock className="mt-1 shrink-0" size={20} />}
        <p>{message}</p>
      </div>
      <ErrorLine message={note} />
      <p className="mb-4 text-center text-xs leading-6 text-slate-500 dark:text-slate-400">اطلاعات مکتب شما روی همین گوشی سالم است و حذف نشده.</p>
      <div className="grid gap-2">
        <button data-testid="license-retry" className={primary} type="button" disabled={busy} onClick={retry}>
          <RefreshCw size={18} className={busy ? 'animate-spin' : ''} /> {busy ? 'در حال بررسی…' : 'بررسی دوباره'}
        </button>
        <button className={secondary} type="button" onClick={() => window.confirm('از حساب خارج شوید؟') && store.logout()}>
          خروج از حساب
        </button>
      </div>
      {session.contact && <p className="mt-4 text-center text-sm font-bold">پشتیبانی: <span dir="ltr">{session.contact}</span></p>}
    </Shell>
  );
}
