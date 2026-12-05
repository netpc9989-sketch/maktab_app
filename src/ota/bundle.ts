/** منطق خالص و امن بستهٔ به‌روزرسانی: مقایسهٔ نسخه، تأیید امضا و تصمیم‌گیری هنگام اجرا. */

export type VerifiedBundle = { version: string; minNative: string; notes: string; js: string; css: string };

export function compareVersions(a: string, b: string): number {
  const left = a.split('.').map((part) => Number.parseInt(part, 10) || 0);
  const right = b.split('.').map((part) => Number.parseInt(part, 10) || 0);
  for (let i = 0; i < Math.max(left.length, right.length, 3); i += 1) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

export function base64ToBytes(value: string) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

const VERSION = /^\d+\.\d+\.\d+$/;

/** بسته فقط وقتی معتبر است که امضای ECDSA P-256 آن با کلید عمومی داخل برنامه درست باشد. */
export async function verifyBundle(raw: string, publicKeyBase64: string): Promise<VerifiedBundle | null> {
  try {
    const envelope = JSON.parse(raw) as { payload?: unknown; signature?: unknown };
    if (typeof envelope.payload !== 'string' || typeof envelope.signature !== 'string') return null;
    const key = await crypto.subtle.importKey('raw', base64ToBytes(publicKeyBase64), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    const valid = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, base64ToBytes(envelope.signature), new TextEncoder().encode(envelope.payload));
    if (!valid) return null;
    const p = JSON.parse(envelope.payload) as Record<string, unknown>;
    if (typeof p.version !== 'string' || !VERSION.test(p.version) || typeof p.js !== 'string' || p.js.length < 100 || typeof p.css !== 'string') return null;
    const minNative = typeof p.minNative === 'string' && VERSION.test(p.minNative) ? p.minNative : '0.0.0';
    return { version: p.version, minNative, notes: typeof p.notes === 'string' ? p.notes : '', js: p.js, css: p.css };
  } catch {
    return null;
  }
}

export type BootInput = {
  version: string;
  minNative: string;
  /** نسخهٔ نصب‌شده با APK */
  builtinVersion: string;
  /** نسخه‌ای که قبلاً بعد از اجرا خراب شده است */
  bad: string | null;
  /** نسخه‌ای که اجرا شده ولی هنوز سالم‌بودنش تأیید نشده (یعنی اجرای قبلی کرش کرده) */
  pending: string | null;
};
export type BootDecision = { run: boolean; discard: boolean; markBad?: string; clearPending: boolean };

export function decideBoot(input: BootInput): BootDecision {
  if (input.pending !== null) return { run: false, discard: true, markBad: input.pending, clearPending: true };
  if (input.bad === input.version) return { run: false, discard: true, clearPending: false };
  // اگر با APK جدیدتر خودِ برنامه از بسته نو‌تر یا برابر شد، بستهٔ قدیمی دیگر لازم نیست.
  if (compareVersions(input.version, input.builtinVersion) <= 0) return { run: false, discard: true, clearPending: false };
  if (compareVersions(input.builtinVersion, input.minNative) < 0) return { run: false, discard: false, clearPending: false };
  return { run: true, discard: false, clearPending: false };
}
