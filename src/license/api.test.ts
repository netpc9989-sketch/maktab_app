import { describe, expect, it } from 'vitest';
import { createApi, type FetchLike } from './api';

type Call = { url: string; body: unknown; method: string };

function fakeFetch(reply: () => Promise<string>, calls: Call[] = []): FetchLike {
  return async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body), method: init.method });
    return { text: reply };
  };
}

describe('ارتباط با پنل', () => {
  it('درخواست را به آدرس درست و با JSON می‌فرستد', async () => {
    const calls: Call[] = [];
    const api = createApi('https://panel.example.ir', fakeFetch(async () => '{"ok":true,"synced_at":"2026-12-04T10:00:00+03:30"}', calls));
    const res = await api.sync({ token: 't', device_id: 'd-12345678', stats: { year: '1405-1406', students: 1, classes: 1, avg: null, passed: 0, failed: 0, incomplete: 1, maktabs: 1, by_class: [] } });
    expect(res.ok).toBe(true);
    expect(calls[0]?.url).toBe('https://panel.example.ir/api/sync.php');
    expect(calls[0]?.method).toBe('POST');
  });

  it('خطای سرور را با کد و پیام فارسی برمی‌گرداند', async () => {
    const api = createApi('https://p.ir', fakeFetch(async () => '{"ok":false,"code":"bad_credentials","message":"رمز درست نیست."}'));
    const res = await api.login({ username: 'a', password: 'b', device_id: 'd-12345678', device_name: 'x', app_version: '1' });
    expect(res).toEqual({ ok: false, code: 'bad_credentials', message: 'رمز درست نیست.' });
  });

  it('پاسخ غیر JSON را خطای سرور می‌داند', async () => {
    const api = createApi('https://p.ir', fakeFetch(async () => '<html>502</html>'));
    const res = await api.refresh({ token: 't', device_id: 'd-12345678', app_version: '1' });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('server');
  });

  it('قطع اینترنت را خطای شبکه می‌داند', async () => {
    const api = createApi('https://p.ir', async () => {
      throw new TypeError('Failed to fetch');
    });
    const res = await api.refresh({ token: 't', device_id: 'd-12345678', app_version: '1' });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('network');
  });
});
