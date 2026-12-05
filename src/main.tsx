import { runOtaIfAvailable } from './ota/boot';

// اگر بستهٔ به‌روزرسانیِ معتبری روی گوشی باشد همان اجرا می‌شود؛ وگرنه برنامهٔ نصب‌شده.
void runOtaIfAvailable().then((ran) => (ran ? undefined : import('./start')));
