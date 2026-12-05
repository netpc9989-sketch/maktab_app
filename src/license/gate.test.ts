import { describe, expect, it } from 'vitest';
import { daysUntil, describeDevice, evaluateGate, ymdTehran, type Session } from './gate';

const DAY = 86_400_000;
const HOUR = 3_600_000;
/** ۲۰۲۶-۱۲-۰۴، ساعت ۱۱:۳۰ به وقت ایران */
const NOW = Date.UTC(2026, 11, 4, 8, 0, 0);

const session = (over: Partial<Session> = {}): Session => ({
  token: 't',
  username: 'm1',
  schoolName: 'مکتب نمونه',
  cityName: 'شهرستان نمونه',
  expiresAt: '2027-03-21',
  lastVerifiedAt: NOW,
  skewMs: 0,
  maxSeenAt: NOW,
  graceDays: 60,
  maxMaktabs: 1,
  contact: '',
  mustChange: false,
  ...over,
});

describe('دروازهٔ اشتراک', () => {
  it('بدون ورود، صفحهٔ ورود نشان داده می‌شود', () => {
    expect(evaluateGate(null, NOW)).toEqual({ kind: 'login' });
  });

  it('با اشتراک معتبر باز است و روزهای مانده را می‌دهد', () => {
    expect(evaluateGate(session(), NOW)).toEqual({ kind: 'ok', daysLeft: 107 });
  });

  it('روز آخر اشتراک هنوز باز است؛ روز بعد قفل می‌شود', () => {
    expect(evaluateGate(session({ expiresAt: '2026-12-04' }), NOW)).toEqual({ kind: 'ok', daysLeft: 0 });
    const gate = evaluateGate(session({ expiresAt: '2026-12-03' }), NOW);
    expect(gate.kind).toBe('locked');
    if (gate.kind === 'locked') expect(gate.code).toBe('expired');
  });

  it('اشتراک نامحدود همیشه باز است', () => {
    expect(evaluateGate(session({ expiresAt: null }), NOW)).toEqual({ kind: 'ok', daysLeft: null });
  });

  it('قفل سرور اولویت دارد', () => {
    const gate = evaluateGate(session({ lock: { code: 'school_suspended', message: 'تعلیق شد' } }), NOW);
    expect(gate).toEqual({ kind: 'locked', code: 'school_suspended', message: 'تعلیق شد' });
  });

  it('رمز موقت باید عوض شود', () => {
    expect(evaluateGate(session({ mustChange: true }), NOW)).toEqual({ kind: 'change-password' });
  });

  it('بعد از مهلت آفلاین، تأیید آنلاین می‌خواهد', () => {
    const old = NOW - 61 * DAY;
    expect(evaluateGate(session({ lastVerifiedAt: old, maxSeenAt: old }), NOW)).toEqual({ kind: 'needs-online', reason: 'grace' });
    const fine = NOW - 59 * DAY;
    expect(evaluateGate(session({ lastVerifiedAt: fine, maxSeenAt: fine }), NOW).kind).toBe('ok');
  });

  it('عقب‌بردن ساعت گوشی تشخیص داده می‌شود', () => {
    expect(evaluateGate(session(), NOW - 7 * HOUR)).toEqual({ kind: 'needs-online', reason: 'clock' });
    expect(evaluateGate(session(), NOW - 2 * HOUR).kind).toBe('ok');
  });

  it('اختلاف ساعت گوشی با سرور جبران می‌شود', () => {
    // ساعت گوشی دو روز عقب است ولی آخرین تأیید آنلاین این اختلاف را ثبت کرده است.
    expect(evaluateGate(session({ skewMs: 2 * DAY }), NOW - 2 * DAY).kind).toBe('ok');
  });

  it('تاریخ ایران در مرز نیمه‌شب درست حساب می‌شود', () => {
    expect(ymdTehran(Date.UTC(2026, 11, 4, 20, 29))).toBe('2026-12-04');
    expect(ymdTehran(Date.UTC(2026, 11, 4, 20, 30))).toBe('2026-12-05');
    expect(daysUntil('2026-12-05', Date.UTC(2026, 11, 4, 20, 30))).toBe(0);
  });

  it('نام دستگاه از User-Agent استخراج می‌شود', () => {
    expect(describeDevice('Mozilla/5.0 (Linux; Android 13; SM-A135F Build/TP1A) AppleWebKit/537.36')).toBe('SM-A135F');
    expect(describeDevice('Mozilla/5.0 (Linux; Android 10; K) Chrome')).toBe('K');
    expect(describeDevice('Mozilla/5.0 (Windows NT 10.0)')).toBe('مرورگر');
  });
});
