import { del, get } from 'idb-keyval';
import packageInfo from '../../package.json';
import { decideBoot, verifyBundle, type VerifiedBundle } from './bundle';
import { OTA_ENABLED, OTA_PUBLIC_KEY } from './config';

export const BUNDLE_KEY = 'mko.bundle';
export const PENDING_KEY = 'mko.pending';
export const BAD_KEY = 'mko.bad';

declare global {
  interface Window {
    /** نسخهٔ پوستهٔ نصب‌شده (APK)؛ بستهٔ به‌روزرسانی هم از همین‌جا آن را می‌خواند. */
    __MKO_NATIVE__?: string;
  }
}

export function nativeVersion(): string {
  return window.__MKO_NATIVE__ ?? packageInfo.version;
}

const storage = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string): void {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* حافظه در دسترس نیست. */
    }
  },
  remove(key: string): void {
    try {
      localStorage.removeItem(key);
    } catch {
      /* حافظه در دسترس نیست. */
    }
  },
};

async function execute(bundle: VerifiedBundle): Promise<void> {
  const style = document.createElement('style');
  style.setAttribute('data-ota', bundle.version);
  style.textContent = bundle.css;
  document.head.appendChild(style);
  const url = URL.createObjectURL(new Blob([bundle.js], { type: 'text/javascript' }));
  try {
    await import(/* @vite-ignore */ url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * اگر بستهٔ به‌روزرسانیِ امضاشده‌ای روی گوشی باشد و از نسخهٔ نصب‌شده نو‌تر باشد، آن را اجرا می‌کند.
 * هر مشکلی پیش بیاید، برنامه با نسخهٔ نصب‌شده اجرا می‌شود (برمی‌گرداند false).
 */
export async function runOtaIfAvailable(): Promise<boolean> {
  window.__MKO_NATIVE__ = packageInfo.version;
  if (!OTA_ENABLED) return false;
  try {
    const raw = await get<string>(BUNDLE_KEY);
    if (!raw) {
      storage.remove(PENDING_KEY);
      return false;
    }
    const bundle = await verifyBundle(raw, OTA_PUBLIC_KEY);
    if (!bundle) {
      await del(BUNDLE_KEY);
      storage.remove(PENDING_KEY);
      return false;
    }
    const decision = decideBoot({ version: bundle.version, minNative: bundle.minNative, builtinVersion: packageInfo.version, bad: storage.get(BAD_KEY), pending: storage.get(PENDING_KEY) });
    if (decision.markBad) storage.set(BAD_KEY, decision.markBad);
    if (decision.clearPending) storage.remove(PENDING_KEY);
    if (decision.discard) await del(BUNDLE_KEY);
    if (!decision.run) return false;
    storage.set(PENDING_KEY, bundle.version);
    await execute(bundle);
    return true;
  } catch {
    return false;
  }
}

/** بعد از چند ثانیه اجرای سالم، بستهٔ جدید «سالم» علامت می‌خورد؛ وگرنه دفعهٔ بعد کنار گذاشته می‌شود. */
export function markHealthy(): void {
  window.setTimeout(() => storage.remove(PENDING_KEY), 3000);
}
