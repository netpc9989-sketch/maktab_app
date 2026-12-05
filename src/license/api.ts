export type LicenseInfo = {
  school_name: string;
  city_name: string;
  expires_at: string | null;
  days_left: number | null;
  offline_grace_days: number;
  max_maktabs?: number;
  latest_version?: string;
  download_url?: string;
  ota?: { version: string; min_native: string; url: string; size: number; notes: string } | null;
  contact: string;
  must_change: boolean;
  server_time: string;
};

export type ApiFail = { ok: false; code: string; message: string };
export type ApiOk<T> = { ok: true; data: T };
export type ApiResult<T> = ApiOk<T> | ApiFail;

export type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal },
) => Promise<{ text: () => Promise<string> }>;

export const NETWORK_MESSAGE = 'اتصال به سرور برقرار نشد. اینترنت را بررسی کنید.';

export function createApi(baseUrl: string, fetchFn: FetchLike, timeoutMs = 20_000) {
  async function post<T>(path: string, body: Record<string, unknown>): Promise<ApiResult<T>> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let text = '';
    try {
      const response = await fetchFn(`${baseUrl}/api/${path}.php`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      text = await response.text();
    } catch {
      return { ok: false, code: 'network', message: NETWORK_MESSAGE };
    } finally {
      clearTimeout(timer);
    }

    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      return { ok: false, code: 'server', message: 'پاسخ سرور نامعتبر است؛ کمی بعد دوباره تلاش کنید.' };
    }
    if (typeof json !== 'object' || json === null || typeof (json as { ok?: unknown }).ok !== 'boolean') {
      return { ok: false, code: 'server', message: 'پاسخ سرور نامعتبر است؛ کمی بعد دوباره تلاش کنید.' };
    }
    const record = json as { ok: boolean; code?: unknown; message?: unknown };
    if (record.ok) return { ok: true, data: json as T };
    return {
      ok: false,
      code: typeof record.code === 'string' ? record.code : 'server',
      message: typeof record.message === 'string' ? record.message : 'خطای ناشناخته از سرور.',
    };
  }

  return {
    login: (body: { username: string; password: string; device_id: string; device_name: string; app_version: string }) =>
      post<{ token: string; license: LicenseInfo }>('login', body),
    refresh: (body: { token: string; device_id: string; app_version: string }) => post<{ license: LicenseInfo }>('refresh', body),
    sync: (body: { token: string; device_id: string; stats: SyncStats }) => post<{ synced_at: string }>('sync', body),
    changePassword: (body: { token: string; device_id: string; old_password: string; new_password: string }) =>
      post<Record<string, never>>('change_password', body),
  };
}

export type ApiClient = ReturnType<typeof createApi>;

export type SyncStats = {
  year: string;
  students: number;
  classes: number;
  avg: number | null;
  passed: number;
  failed: number;
  incomplete: number;
  maktabs: number;
  by_class: { name: string; students: number; avg: number | null }[];
};
