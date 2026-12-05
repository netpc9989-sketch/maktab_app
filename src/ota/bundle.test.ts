import { describe, expect, it } from 'vitest';
import { compareVersions, decideBoot, verifyBundle } from './bundle';

const JS = `export const x = ${'1'.repeat(120)};`;

async function sign(payload: string, pair: CryptoKeyPair): Promise<string> {
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, pair.privateKey, new TextEncoder().encode(payload)));
  return btoa(String.fromCharCode(...sig));
}

async function makePair(): Promise<{ pair: CryptoKeyPair; publicB64: string }> {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  return { pair, publicB64: btoa(String.fromCharCode(...raw)) };
}

const payloadOf = (over: Record<string, unknown> = {}) => JSON.stringify({ version: '1.6.1', minNative: '1.6.0', notes: 'بهبود', js: JS, css: 'body{}', ...over });

describe('نسخه‌ها', () => {
  it('نسخه‌ها را درست مقایسه می‌کند', () => {
    expect(compareVersions('1.6.1', '1.6.0')).toBe(1);
    expect(compareVersions('1.10.0', '1.9.9')).toBe(1);
    expect(compareVersions('1.6.0', '1.6.0')).toBe(0);
    expect(compareVersions('1.5.9', '1.6.0')).toBe(-1);
    expect(compareVersions('2.0', '1.9.9')).toBe(1);
  });
});

describe('تأیید امضای بسته', () => {
  it('بستهٔ امضاشده با کلید درست پذیرفته می‌شود', async () => {
    const { pair, publicB64 } = await makePair();
    const payload = payloadOf();
    const raw = JSON.stringify({ payload, signature: await sign(payload, pair) });
    const bundle = await verifyBundle(raw, publicB64);
    expect(bundle?.version).toBe('1.6.1');
    expect(bundle?.minNative).toBe('1.6.0');
    expect(bundle?.css).toBe('body{}');
  });

  it('بستهٔ دست‌کاری‌شده یا با کلید دیگر رد می‌شود', async () => {
    const { pair, publicB64 } = await makePair();
    const other = await makePair();
    const payload = payloadOf();
    const signature = await sign(payload, pair);
    expect(await verifyBundle(JSON.stringify({ payload: payloadOf({ js: `${JS}alert(1)` }), signature }), publicB64)).toBeNull();
    expect(await verifyBundle(JSON.stringify({ payload, signature }), other.publicB64)).toBeNull();
  });

  it('ساختار خراب یا نسخهٔ نامعتبر رد می‌شود', async () => {
    const { pair, publicB64 } = await makePair();
    expect(await verifyBundle('not json', publicB64)).toBeNull();
    expect(await verifyBundle('{}', publicB64)).toBeNull();
    const bad = payloadOf({ version: 'latest' });
    expect(await verifyBundle(JSON.stringify({ payload: bad, signature: await sign(bad, pair) }), publicB64)).toBeNull();
  });
});

describe('تصمیم هنگام اجرای برنامه', () => {
  const base = { version: '1.6.1', minNative: '1.6.0', builtinVersion: '1.6.0', bad: null, pending: null };

  it('بستهٔ نو‌تر و سازگار اجرا می‌شود', () => {
    expect(decideBoot(base)).toEqual({ run: true, discard: false, clearPending: false });
  });

  it('اگر اجرای قبلی سالم تأیید نشده بود، بسته خراب حساب و کنار گذاشته می‌شود', () => {
    expect(decideBoot({ ...base, pending: '1.6.1' })).toEqual({ run: false, discard: true, markBad: '1.6.1', clearPending: true });
  });

  it('نسخهٔ خراب‌شده دوباره اجرا نمی‌شود ولی نسخهٔ بعدی می‌تواند', () => {
    expect(decideBoot({ ...base, bad: '1.6.1' }).run).toBe(false);
    expect(decideBoot({ ...base, version: '1.6.2', bad: '1.6.1' }).run).toBe(true);
  });

  it('وقتی APK نو‌تر یا برابر است، بستهٔ قدیمی حذف می‌شود', () => {
    expect(decideBoot({ ...base, builtinVersion: '1.6.1' })).toEqual({ run: false, discard: true, clearPending: false });
    expect(decideBoot({ ...base, builtinVersion: '1.7.0' }).discard).toBe(true);
  });

  it('اگر پوستهٔ نصب‌شده برای بسته قدیمی است، بسته اجرا نمی‌شود ولی نگه داشته می‌شود', () => {
    expect(decideBoot({ ...base, minNative: '1.7.0' })).toEqual({ run: false, discard: false, clearPending: false });
  });
});
