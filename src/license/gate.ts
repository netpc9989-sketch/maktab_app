/** منطق خالص تصمیم‌گیری دربارهٔ باز بودن یا قفل بودن اپ؛ بدون وابستگی به مرورگر. */

export type Session = {
  token: string;
  username: string;
  schoolName: string;
  cityName: string;
  /** تاریخ پایان اشتراک شهرستان (YYYY-MM-DD)؛ null یعنی نامحدود */
  expiresAt: string | null;
  /** زمان (میلی‌ثانیهٔ سرور) آخرین تأیید آنلاین */
  lastVerifiedAt: number;
  /** اختلاف ساعت سرور و ساعت گوشی در آخرین تأیید آنلاین */
  skewMs: number;
  /** بیشترین زمانی که اپ دیده است؛ برای تشخیص عقب‌بردن ساعت گوشی */
  maxSeenAt: number;
  graceDays: number;
  /** تعداد مکتب‌هایی که این حساب اجازهٔ ثبت داخل اپ دارد (فقط مدیر پنل آن را زیاد می‌کند) */
  maxMaktabs: number;
  contact: string;
  mustChange: boolean;
  /** جدیدترین نسخهٔ APK و لینک دانلودش */
  latestVersion?: string;
  downloadUrl?: string;
  /** بستهٔ به‌روزرسانی آنلاین (بدون نصب APK) */
  ota?: { version: string; minNative: string; url: string; size: number; notes: string };
  lock?: { code: string; message: string };
  lastSyncAt?: number;
};

export type Gate =
  | { kind: 'login' }
  | { kind: 'locked'; code: string; message: string }
  | { kind: 'change-password' }
  | { kind: 'needs-online'; reason: 'clock' | 'grace' }
  | { kind: 'ok'; daysLeft: number | null };

export const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const TEHRAN_OFFSET_MS = 3.5 * HOUR_MS;
/** عقب‌رفتن ساعت بیشتر از این مقدار، نیازمند تأیید آنلاین است. */
const CLOCK_TOLERANCE_MS = 6 * HOUR_MS;

const pad = (n: number): string => String(n).padStart(2, '0');

/** تاریخ میلادی (YYYY-MM-DD) به وقت ایران برای یک زمان. */
export function ymdTehran(ms: number): string {
  const d = new Date(ms + TEHRAN_OFFSET_MS);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

function ymdParts(ymd: string): [number, number, number] {
  const [y, m, d] = ymd.split('-').map(Number);
  return [y ?? 0, m ?? 1, d ?? 1];
}

/** تعداد روز تا تاریخ؛ منفی یعنی گذشته. */
export function daysUntil(ymd: string, nowMs: number): number {
  const [y, m, d] = ymdParts(ymd);
  const [ty, tm, td] = ymdParts(ymdTehran(nowMs));
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(ty, tm - 1, td)) / DAY_MS);
}

export function effectiveNow(session: Session | null, deviceNow: number): number {
  return deviceNow + (session?.skewMs ?? 0);
}

export const EXPIRED_MESSAGE = 'اشتراک شهرستان به پایان رسیده است. برای تمدید با پشتیبانی تماس بگیرید.';

export function evaluateGate(session: Session | null, deviceNow: number): Gate {
  if (!session) return { kind: 'login' };
  if (session.lock) return { kind: 'locked', code: session.lock.code, message: session.lock.message };

  const now = effectiveNow(session, deviceNow);
  const left = session.expiresAt ? daysUntil(session.expiresAt, now) : null;
  if (left !== null && left < 0) return { kind: 'locked', code: 'expired', message: EXPIRED_MESSAGE };
  if (session.mustChange) return { kind: 'change-password' };
  if (now < session.maxSeenAt - CLOCK_TOLERANCE_MS) return { kind: 'needs-online', reason: 'clock' };
  if (now - session.lastVerifiedAt > session.graceDays * DAY_MS) return { kind: 'needs-online', reason: 'grace' };
  return { kind: 'ok', daysLeft: left };
}

/** کلید مقایسه برای اینکه فقط با تغییر واقعی وضعیت، رابط کاربری دوباره رسم شود. */
export function gateKey(gate: Gate): string {
  switch (gate.kind) {
    case 'locked':
      return `locked:${gate.code}`;
    case 'needs-online':
      return `needs-online:${gate.reason}`;
    case 'ok':
      return `ok:${gate.daysLeft ?? 'x'}`;
    default:
      return gate.kind;
  }
}

/** نام کوتاه دستگاه از User-Agent برای نمایش در پنل (مثل SM-A135F). */
export function describeDevice(userAgent: string): string {
  const android = /Android[\s\d.]*;\s*([^;)]+)/i.exec(userAgent);
  const model = android?.[1]?.replace(/\s*Build\/.*$/i, '').trim();
  if (model) return model.slice(0, 80);
  if (/Android/i.test(userAgent)) return 'Android';
  if (/iPhone|iPad|iPod/i.test(userAgent)) return 'iOS';
  return 'مرورگر';
}
