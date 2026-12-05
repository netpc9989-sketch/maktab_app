import { newId, type Data } from '../domain';
import type { ApiClient, ApiFail, ApiResult, LicenseInfo } from './api';
import { effectiveNow, evaluateGate, gateKey, type Gate, type Session } from './gate';
import { buildSyncStats, latestYear } from './stats';

export type KeyValue = { get(key: string): string | null; set(key: string, value: string): void; remove(key: string): void };

export const SESSION_KEY = 'mkl.session';
export const DEVICE_KEY = 'mkl.device';
export const OWNER_KEY = 'mkl.owner';

const HOUR_MS = 3_600_000;
const MINUTE_MS = 60_000;
/** حداقل فاصلهٔ دو بررسی بی‌صدا با سرور */
const REFRESH_GAP_MS = 10 * MINUTE_MS;
/** آمار بیشتر از هر ۶ ساعت خودکار ارسال نمی‌شود */
const SYNC_GAP_MS = 6 * HOUR_MS;
/** کدهایی که یعنی سرور دسترسی این حساب را رد کرده است. */
const LOCK_CODES = new Set(['device_locked', 'expired', 'school_suspended', 'city_suspended']);

export type StoreState = { enabled: boolean; session: Session | null; gate: Gate };
export type ActionResult = { ok: true } | { ok: false; code: string; message: string };

export type Deps = {
  storage: KeyValue;
  now: () => number;
  api: ApiClient | null;
  enabled: boolean;
  appVersion: string;
  deviceLabel: string;
  fallbackYear: () => string;
  /** پاک‌کردن اطلاعات گوشی هنگام ورود با حساب مکتب دیگر */
  wipe: () => Promise<void>;
};

export const browserStorage: KeyValue = {
  get: (key) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set: (key, value) => {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* حافظهٔ مرورگر در دسترس نیست. */
    }
  },
  remove: (key) => {
    try {
      localStorage.removeItem(key);
    } catch {
      /* حافظهٔ مرورگر در دسترس نیست. */
    }
  },
};

function parseSession(raw: string | null): Session | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<Session> | null;
    if (!v || typeof v.token !== 'string' || typeof v.username !== 'string') return null;
    return {
      token: v.token,
      username: v.username,
      schoolName: String(v.schoolName ?? ''),
      cityName: String(v.cityName ?? ''),
      expiresAt: typeof v.expiresAt === 'string' ? v.expiresAt : null,
      lastVerifiedAt: Number(v.lastVerifiedAt) || 0,
      skewMs: Number(v.skewMs) || 0,
      maxSeenAt: Number(v.maxSeenAt) || 0,
      graceDays: Number(v.graceDays) > 0 ? Number(v.graceDays) : 60,
      maxMaktabs: Number(v.maxMaktabs) >= 1 ? Math.floor(Number(v.maxMaktabs)) : 1,
      contact: String(v.contact ?? ''),
      mustChange: v.mustChange === true,
      ...(v.lock && typeof v.lock.code === 'string' ? { lock: { code: v.lock.code, message: String(v.lock.message ?? '') } } : {}),
      ...(typeof v.lastSyncAt === 'number' ? { lastSyncAt: v.lastSyncAt } : {}),
      ...(typeof v.latestVersion === 'string' ? { latestVersion: v.latestVersion } : {}),
      ...(typeof v.downloadUrl === 'string' ? { downloadUrl: v.downloadUrl } : {}),
      ...(v.ota && typeof v.ota.version === 'string' && typeof v.ota.url === 'string' ? { ota: v.ota } : {}),
    };
  } catch {
    return null;
  }
}

export class LicenseStore {
  private session: Session | null;
  private state: StoreState;
  private readonly listeners = new Set<() => void>();
  private data: Data | null = null;
  private lastRefreshTry = 0;
  private stopFn: (() => void) | null = null;
  private syncing = false;
  private readonly deps: Deps;

  constructor(deps: Deps) {
    this.deps = deps;
    this.session = parseSession(deps.storage.get(SESSION_KEY));
    this.state = this.compute();
  }

  /* ---------- اشتراک در وضعیت (برای React) ---------- */

  getState = (): StoreState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private compute(): StoreState {
    const gate: Gate = this.deps.enabled ? evaluateGate(this.session, this.deps.now()) : { kind: 'ok', daysLeft: null };
    return { enabled: this.deps.enabled, session: this.session, gate };
  }

  private emit(): void {
    this.state = this.compute();
    this.listeners.forEach((listener) => listener());
  }

  private persist(): void {
    if (this.session) this.deps.storage.set(SESSION_KEY, JSON.stringify(this.session));
    else this.deps.storage.remove(SESSION_KEY);
  }

  /* ---------- دستگاه و مالک اطلاعات ---------- */

  deviceId(): string {
    const saved = this.deps.storage.get(DEVICE_KEY);
    if (saved && /^[A-Za-z0-9._-]{8,64}$/.test(saved)) return saved;
    const id = `d-${newId().replace(/[^A-Za-z0-9]/g, '').slice(0, 32)}`;
    this.deps.storage.set(DEVICE_KEY, id);
    return id;
  }

  /* ---------- عملیات ---------- */

  setData(data: Data | null): void {
    this.data = data;
    if (data) void this.maybeSync(false);
  }

  private applyLicense(license: LicenseInfo, login?: { token: string; username: string }): void {
    const deviceNow = this.deps.now();
    const parsed = Date.parse(license.server_time);
    const serverNow = Number.isFinite(parsed) ? parsed : deviceNow;
    const prev = this.session;
    const base: Session = prev ?? {
      token: login?.token ?? '',
      username: login?.username ?? '',
      schoolName: '',
      cityName: '',
      expiresAt: null,
      lastVerifiedAt: 0,
      skewMs: 0,
      maxSeenAt: 0,
      graceDays: 60,
      maxMaktabs: 1,
      contact: '',
      mustChange: false,
    };
    const next: Session = {
      ...base,
      token: login?.token ?? base.token,
      username: login?.username ?? base.username,
      schoolName: license.school_name,
      cityName: license.city_name,
      expiresAt: license.expires_at,
      lastVerifiedAt: serverNow,
      skewMs: serverNow - deviceNow,
      maxSeenAt: serverNow,
      graceDays: license.offline_grace_days > 0 ? license.offline_grace_days : 60,
      maxMaktabs: Number(license.max_maktabs) >= 1 ? Math.floor(Number(license.max_maktabs)) : 1,
      contact: license.contact,
      mustChange: license.must_change,
    };
    delete next.lock;
    next.latestVersion = license.latest_version ?? '';
    next.downloadUrl = license.download_url ?? '';
    if (license.ota) next.ota = { version: license.ota.version, minNative: license.ota.min_native, url: license.ota.url, size: Number(license.ota.size) || 0, notes: license.ota.notes ?? '' };
    else delete next.ota;
    this.session = next;
    this.persist();
    this.emit();
  }

  private handleFailure(res: ApiFail): void {
    if (res.code === 'token_invalid') {
      // رمز بازنشانی یا دستگاه آزاد شده؛ باید دوباره وارد شود.
      this.session = null;
      this.persist();
      this.emit();
      return;
    }
    if (LOCK_CODES.has(res.code) && this.session) {
      this.session = { ...this.session, lock: { code: res.code, message: res.message } };
      this.persist();
      this.emit();
    }
    // خطاهای شبکه و سرور موقتی‌اند و وضعیت را عوض نمی‌کنند.
  }

  /** @param force اگر درست باشد، فاصلهٔ حداقلی بین دو بررسی نادیده گرفته می‌شود. */
  async login(username: string, password: string, force = false): Promise<ActionResult & { wiped?: boolean }> {
    const api = this.deps.api;
    if (!api) return { ok: false, code: 'disabled', message: 'کنترل اشتراک در این نسخه فعال نیست.' };
    const name = username.trim().toLowerCase();
    if (!name || !password) return { ok: false, code: 'bad_request', message: 'نام کاربری و رمز عبور را وارد کنید.' };

    const owner = this.deps.storage.get(OWNER_KEY);
    const mismatch = owner !== null && owner !== name;
    if (mismatch && !force) {
      return {
        ok: false,
        code: 'owner_mismatch',
        message: 'این گوشی قبلاً با حساب دیگری استفاده شده است. با ورود با حساب جدید، اطلاعات قبلی این گوشی پاک می‌شود. ادامه می‌دهید؟',
      };
    }

    const res: ApiResult<{ token: string; license: LicenseInfo }> = await api.login({
      username: name,
      password,
      device_id: this.deviceId(),
      device_name: this.deps.deviceLabel,
      app_version: this.deps.appVersion,
    });
    if (!res.ok) return res;

    if (mismatch) await this.deps.wipe();
    this.deps.storage.set(OWNER_KEY, name);
    this.session = null;
    this.applyLicense(res.data.license, { token: res.data.token, username: name });
    return { ok: true, wiped: mismatch };
  }

  async refresh(opts: { force?: boolean } = {}): Promise<ActionResult | null> {
    const s = this.session;
    const api = this.deps.api;
    if (!s || !api) return null;
    const t = this.deps.now();
    if (!opts.force && t - this.lastRefreshTry < REFRESH_GAP_MS) return null;
    this.lastRefreshTry = t;
    const res = await api.refresh({ token: s.token, device_id: this.deviceId(), app_version: this.deps.appVersion });
    if (res.ok) {
      this.applyLicense(res.data.license);
      void this.maybeSync(false);
      return { ok: true };
    }
    this.handleFailure(res);
    return res;
  }

  async changePassword(oldPassword: string, newPassword: string): Promise<ActionResult> {
    const s = this.session;
    const api = this.deps.api;
    if (!s || !api) return { ok: false, code: 'token_invalid', message: 'نشست شما معتبر نیست؛ دوباره وارد شوید.' };
    const res = await api.changePassword({ token: s.token, device_id: this.deviceId(), old_password: oldPassword, new_password: newPassword });
    if (!res.ok) {
      this.handleFailure(res);
      return res;
    }
    this.session = { ...s, mustChange: false };
    this.persist();
    this.emit();
    return { ok: true };
  }

  logout(): void {
    this.session = null;
    this.persist();
    this.emit();
  }

  async syncNow(): Promise<ActionResult> {
    const s = this.session;
    const api = this.deps.api;
    if (!s || !api) return { ok: false, code: 'token_invalid', message: 'نشست شما معتبر نیست؛ دوباره وارد شوید.' };
    if (!this.data) return { ok: false, code: 'no_data', message: 'اطلاعات برنامه هنوز بارگذاری نشده است.' };
    if (this.syncing) return { ok: false, code: 'busy', message: 'ارسال آمار در حال انجام است.' };
    this.syncing = true;
    const stats = buildSyncStats(this.data, latestYear(this.data, this.deps.fallbackYear()));
    let res: Awaited<ReturnType<ApiClient['sync']>>;
    try {
      res = await api.sync({ token: s.token, device_id: this.deviceId(), stats });
    } finally {
      this.syncing = false;
    }
    if (!res.ok) {
      this.handleFailure(res);
      return res;
    }
    if (this.session) {
      this.session = { ...this.session, lastSyncAt: effectiveNow(this.session, this.deps.now()) };
      this.persist();
      this.emit();
    }
    return { ok: true };
  }

  private async maybeSync(force: boolean): Promise<void> {
    const s = this.session;
    if (!s || !this.data || this.state.gate.kind !== 'ok') return;
    if (!force && s.lastSyncAt !== undefined && effectiveNow(s, this.deps.now()) - s.lastSyncAt < SYNC_GAP_MS) return;
    await this.syncNow();
  }

  /* ---------- اجرای خودکار در پس‌زمینه ---------- */

  private tick(): void {
    const s = this.session;
    if (s) {
      const n = effectiveNow(s, this.deps.now());
      if (n > s.maxSeenAt) {
        this.session = { ...s, maxSeenAt: n };
        this.persist();
      }
    }
    const next = this.compute();
    const changed = gateKey(next.gate) !== gateKey(this.state.gate);
    this.state = next;
    if (changed) this.listeners.forEach((listener) => listener());
  }

  /** شروع بررسی‌های دوره‌ای؛ تابع توقف را برمی‌گرداند. چندبار صدا زدن بی‌خطر است. */
  start(): () => void {
    if (!this.deps.enabled || typeof window === 'undefined') return () => undefined;
    if (this.stopFn) return this.stopFn;

    const refresh = (): void => void this.refresh();
    const onVisible = (): void => {
      if (document.visibilityState === 'visible') refresh();
    };
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', onVisible);
    const ticker = window.setInterval(() => this.tick(), MINUTE_MS);
    const poller = window.setInterval(refresh, 30 * MINUTE_MS);
    refresh();

    this.stopFn = () => {
      window.removeEventListener('online', refresh);
      document.removeEventListener('visibilitychange', onVisible);
      window.clearInterval(ticker);
      window.clearInterval(poller);
      this.stopFn = null;
    };
    return this.stopFn;
  }
}

