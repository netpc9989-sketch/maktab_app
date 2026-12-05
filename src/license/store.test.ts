import { describe, expect, it } from 'vitest';
import { emptyData } from '../domain';
import type { ApiClient, ApiFail, LicenseInfo } from './api';
import { DEVICE_KEY, LicenseStore, OWNER_KEY, SESSION_KEY, type Deps, type KeyValue } from './store';

const NOW = Date.UTC(2026, 11, 4, 8, 0, 0);
const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function memory(): KeyValue & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return { map, get: (k) => map.get(k) ?? null, set: (k, v) => void map.set(k, v), remove: (k) => void map.delete(k) };
}

const license = (over: Partial<LicenseInfo> = {}): LicenseInfo => ({
  school_name: 'مکتب نور',
  city_name: 'شهرستان الف',
  expires_at: '2027-03-21',
  days_left: 107,
  offline_grace_days: 60,
  contact: '09120000000',
  must_change: false,
  server_time: new Date(NOW).toISOString(),
  ...over,
});

const netFail = async (): Promise<ApiFail> => ({ ok: false, code: 'network', message: 'اتصال برقرار نشد.' });
const fakeApi = (over: Partial<ApiClient> = {}): ApiClient => ({ login: netFail, refresh: netFail, sync: netFail, changePassword: netFail, ...over });
const loginOk = (info: LicenseInfo = license()): ApiClient['login'] => async () => ({ ok: true, data: { token: 'a'.repeat(64), license: info } });

function make(api: ApiClient | null, storage = memory(), extra: Partial<Deps> = {}) {
  let wiped = 0;
  const store = new LicenseStore({
    storage,
    now: () => NOW,
    api,
    enabled: true,
    appVersion: '1.5.0',
    deviceLabel: 'Test',
    fallbackYear: () => '1405-1406',
    wipe: async () => {
      wiped += 1;
    },
    ...extra,
  });
  return { store, storage, wiped: () => wiped };
}

describe('مدیر اشتراک اپ', () => {
  it('ورود موفق نشست را ذخیره و اپ را باز می‌کند', async () => {
    const { store, storage } = make(fakeApi({ login: loginOk() }));
    expect(store.getState().gate.kind).toBe('login');
    const res = await store.login('  M1 ', 'secret123');
    expect(res.ok).toBe(true);
    expect(store.getState().gate).toEqual({ kind: 'ok', daysLeft: 107 });
    expect(store.getState().session?.username).toBe('m1');
    expect(storage.get(OWNER_KEY)).toBe('m1');
    expect(storage.get(SESSION_KEY)).toContain('مکتب نور');
    expect(storage.get(DEVICE_KEY)).toMatch(/^d-[A-Za-z0-9]{8,}$/);
  });

  it('شناسهٔ دستگاه بین اجراها ثابت می‌ماند', () => {
    const shared = memory();
    const first = make(null, shared).store.deviceId();
    const second = make(null, shared).store.deviceId();
    expect(second).toBe(first);
  });

  it('ورود ناموفق پیام سرور را می‌دهد و نشستی نمی‌سازد', async () => {
    const api = fakeApi({ login: async () => ({ ok: false, code: 'bad_credentials', message: 'رمز درست نیست.' }) });
    const { store } = make(api);
    const res = await store.login('m1', 'x');
    expect(res).toEqual({ ok: false, code: 'bad_credentials', message: 'رمز درست نیست.' });
    expect(store.getState().gate.kind).toBe('login');
  });

  it('رمز موقت: تا تغییر رمز، اپ باز نمی‌شود', async () => {
    const api = fakeApi({ login: loginOk(license({ must_change: true })), changePassword: async () => ({ ok: true, data: {} }) });
    const { store } = make(api);
    await store.login('m1', 'temp-pass-1');
    expect(store.getState().gate.kind).toBe('change-password');
    expect((await store.changePassword('temp-pass-1', 'my-new-pass')).ok).toBe(true);
    expect(store.getState().gate.kind).toBe('ok');
  });

  it('ورود با حساب دیگر روی گوشی، فقط با تأیید اطلاعات قبلی را پاک می‌کند', async () => {
    const storage = memory();
    storage.set(OWNER_KEY, 'old-school');
    let calls = 0;
    const api = fakeApi({
      login: async () => {
        calls += 1;
        return { ok: true, data: { token: 'b'.repeat(64), license: license() } };
      },
    });
    const { store, wiped } = make(api, storage);
    const first = await store.login('new-school', 'secret123');
    expect(first.ok).toBe(false);
    if (!first.ok) expect(first.code).toBe('owner_mismatch');
    expect(calls).toBe(0);
    expect(wiped()).toBe(0);
    const forced = await store.login('new-school', 'secret123', true);
    expect(forced.ok).toBe(true);
    expect(wiped()).toBe(1);
    expect(storage.get(OWNER_KEY)).toBe('new-school');
  });

  it('قفل دستگاه از سرور، اپ را قفل می‌کند و با رفع مشکل باز می‌شود', async () => {
    let locked = true;
    const api = fakeApi({
      login: loginOk(),
      refresh: async () => (locked ? { ok: false, code: 'device_locked', message: 'روی دستگاه دیگری فعال است.' } : { ok: true, data: { license: license() } }),
    });
    const { store } = make(api);
    await store.login('m1', 'secret123');
    await store.refresh({ force: true });
    expect(store.getState().gate).toEqual({ kind: 'locked', code: 'device_locked', message: 'روی دستگاه دیگری فعال است.' });
    locked = false;
    await store.refresh({ force: true });
    expect(store.getState().gate.kind).toBe('ok');
  });

  it('توکن باطل‌شده (بازنشانی رمز) کاربر را به صفحهٔ ورود برمی‌گرداند', async () => {
    const api = fakeApi({ login: loginOk(), refresh: async () => ({ ok: false, code: 'token_invalid', message: 'دوباره وارد شوید.' }) });
    const { store, storage } = make(api);
    await store.login('m1', 'secret123');
    await store.refresh({ force: true });
    expect(store.getState().gate.kind).toBe('login');
    expect(storage.get(SESSION_KEY)).toBeNull();
  });

  it('قطع اینترنت هیچ چیز را قفل نمی‌کند', async () => {
    const { store } = make(fakeApi({ login: loginOk() }));
    await store.login('m1', 'secret123');
    const res = await store.refresh({ force: true });
    expect(res).toEqual({ ok: false, code: 'network', message: 'اتصال برقرار نشد.' });
    expect(store.getState().gate.kind).toBe('ok');
  });

  it('بررسی بی‌صدا پشت‌سرهم تکرار نمی‌شود', async () => {
    let calls = 0;
    const api = fakeApi({
      login: loginOk(),
      refresh: async () => {
        calls += 1;
        return { ok: true, data: { license: license() } };
      },
    });
    const { store } = make(api);
    await store.login('m1', 'secret123');
    await store.refresh();
    expect(await store.refresh()).toBeNull();
    expect(calls).toBe(1);
  });

  it('ارسال دستی آمار، آمار خلاصه را می‌فرستد و زمانش را ثبت می‌کند', async () => {
    const sent: unknown[] = [];
    const api = fakeApi({
      login: loginOk(),
      sync: async (body) => {
        sent.push(body.stats);
        return { ok: true, data: { synced_at: 'x' } };
      },
    });
    const { store } = make(api);
    store.setData(emptyData());
    await store.login('m1', 'secret123');
    expect((await store.syncNow()).ok).toBe(true);
    expect(sent).toHaveLength(1);
    expect(store.getState().session?.lastSyncAt).toBe(NOW);
  });

  it('وقتی اطلاعات بارگذاری شد، اولین ارسال خودکار انجام می‌شود', async () => {
    let sent = 0;
    const api = fakeApi({
      login: loginOk(),
      sync: async () => {
        sent += 1;
        return { ok: true, data: { synced_at: 'x' } };
      },
    });
    const { store } = make(api);
    await store.login('m1', 'secret123');
    store.setData(emptyData());
    await flush();
    expect(sent).toBe(1);
    store.setData(emptyData());
    await flush();
    expect(sent).toBe(1);
  });

  it('بدون اطلاعات بارگذاری‌شده، ارسال انجام نمی‌شود', async () => {
    const { store } = make(fakeApi({ login: loginOk() }));
    await store.login('m1', 'secret123');
    const res = await store.syncNow();
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('no_data');
  });

  it('نشست بعد از بستن و بازکردن اپ برمی‌گردد و خروج آن را پاک می‌کند', async () => {
    const storage = memory();
    const first = make(fakeApi({ login: loginOk() }), storage);
    await first.store.login('m1', 'secret123');
    const second = make(null, storage);
    expect(second.store.getState().gate.kind).toBe('ok');
    second.store.logout();
    expect(second.store.getState().gate.kind).toBe('login');
    expect(storage.get(SESSION_KEY)).toBeNull();
  });

  it('وقتی کنترل اشتراک خاموش است، اپ همیشه باز است', async () => {
    const { store } = make(null, memory(), { enabled: false });
    expect(store.getState().gate.kind).toBe('ok');
    const res = await store.login('m1', 'x');
    expect(res.ok).toBe(false);
  });

  it('تعداد مکتب مجاز از سرور می‌آید و پیش‌فرضش یک است', async () => {
    const withLimit = make(fakeApi({ login: loginOk(license({ max_maktabs: 3 })) }));
    await withLimit.store.login('m1', 'secret123');
    expect(withLimit.store.getState().session?.maxMaktabs).toBe(3);
    const old = make(fakeApi({ login: loginOk(license()) }));
    await old.store.login('m1', 'secret123');
    expect(old.store.getState().session?.maxMaktabs).toBe(1);
  });
});
