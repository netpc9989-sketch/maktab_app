/**
 * آدرس پنل (بدون اسلش پایانی) مثل https://panel.example.ir
 * - اگر خالی بماند، کنترل اشتراک غیرفعال است و اپ مثل نسخهٔ ۱.۴.۰ کار می‌کند.
 * - می‌توانید آن را این‌جا بنویسید یا هنگام ساخت APK با متغیر VITE_PANEL_URL بدهید
 *   (GitHub ← Settings ← Secrets and variables ← Actions ← Variables ← PANEL_URL).
 * - فقط HTTPS پذیرفته می‌شود.
 */
const FALLBACK_PANEL_URL = '';

const fromEnv = (import.meta.env.VITE_PANEL_URL as string | undefined) ?? '';

export const PANEL_URL: string = (fromEnv || FALLBACK_PANEL_URL).trim().replace(/\/+$/, '');
export const LICENSE_ENABLED: boolean = /^https:\/\/[^\s/]+/i.test(PANEL_URL);
