import { set } from 'idb-keyval';
import packageInfo from '../../package.json';
import { compareVersions, verifyBundle } from './bundle';
import { BUNDLE_KEY } from './boot';
import { OTA_PUBLIC_KEY } from './config';

export type UpdateResult = { ok: true; version: string } | { ok: false; message: string };

/** بستهٔ به‌روزرسانی را از پنل می‌گیرد (با نوار پیشرفت)، امضایش را می‌سنجد و برای اجرای بعدی ذخیره می‌کند. */
export async function downloadAndInstall(url: string, expectedSize: number, onProgress: (fraction: number) => void): Promise<UpdateResult> {
  try {
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) return { ok: false, message: 'دریافت به‌روزرسانی انجام نشد. بعداً دوباره تلاش کنید.' };

    let text: string;
    if (response.body && expectedSize > 0) {
      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let received = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        received += value.length;
        onProgress(Math.min(0.99, received / expectedSize));
      }
      const joined = new Uint8Array(received);
      let offset = 0;
      for (const chunk of chunks) {
        joined.set(chunk, offset);
        offset += chunk.length;
      }
      text = new TextDecoder().decode(joined);
    } else {
      text = await response.text();
    }

    const bundle = await verifyBundle(text, OTA_PUBLIC_KEY);
    if (!bundle) return { ok: false, message: 'امضای به‌روزرسانی معتبر نیست؛ نصب نشد.' };
    const native = window.__MKO_NATIVE__ ?? packageInfo.version;
    if (compareVersions(bundle.version, packageInfo.version) <= 0) return { ok: false, message: 'این نسخه از نسخهٔ فعلی جدیدتر نیست.' };
    if (compareVersions(native, bundle.minNative) < 0) return { ok: false, message: 'این به‌روزرسانی به نصب نسخهٔ جدید برنامه نیاز دارد.' };
    await set(BUNDLE_KEY, text);
    onProgress(1);
    return { ok: true, version: bundle.version };
  } catch {
    return { ok: false, message: 'اتصال به سرور برقرار نشد. اینترنت را بررسی کنید.' };
  }
}
