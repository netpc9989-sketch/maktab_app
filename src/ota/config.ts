/**
 * کلید عمومی تأیید بستهٔ به‌روزرسانی (base64 نقطهٔ P-256).
 * هنگام ساخت APK از متغیر VITE_OTA_PUBLIC_KEY گرفته می‌شود (workflow آن را از راز OTA_SECRET می‌سازد).
 * خالی باشد، به‌روزرسانی آنلاین غیرفعال است و فقط نسخهٔ نصب‌شده اجرا می‌شود.
 */
export const OTA_PUBLIC_KEY: string = ((import.meta.env.VITE_OTA_PUBLIC_KEY as string | undefined) ?? '').trim();
export const OTA_ENABLED: boolean = OTA_PUBLIC_KEY.length > 0;
