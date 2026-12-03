# گزارش بازبینی فنی نسخه 1.1.1

## ایرادهای قطعی مشاهده‌شده در نسخه 1.1.0

1. فایل `src/lib/platform.ts` برای تمام محیط‌ها فقط `window.print()` را اجرا می‌کرد. در اپ Capacitor اندروید، این مسیر به‌تنهایی پنجره چاپ سیستمی را فراخوانی نمی‌کند.
2. دکمه چاپ آمار در `src/app/App.tsx` مستقیماً `window.print()` را اجرا می‌کرد و از هیچ مسیر بومی اندروید استفاده نمی‌کرد.
3. پوشه `android/` در ZIP اصلی وجود نداشت؛ Workflow در GitHub آن را در زمان اجرا با `npx cap add android` می‌ساخت. بنابراین آرشیو سورس، پروژه Gradle آماده و قابل بازکردن در Android Studio نداشت.
4. اسکریپت ساخت محلی APK از `./gradlew` استفاده می‌کرد و برای اجرای مستقیم در Windows مناسب نبود.
5. ZIP اصلی `package-lock.json` نداشت؛ بنابراین نصب تکرارپذیر با `npm ci` ممکن نبود.
6. فایل‌های اصلی رابط، به‌خصوص `App.tsx` و `GradeEntry.tsx`، بسیار فشرده و دشوارخوان بودند. این وضعیت نگهداری و بازبینی را سخت می‌کند.

## تغییرات نسخه 1.1.1

- افزودن پل بومی Capacitor با نام `NativePrint` و استفاده از Android `PrintManager` و `WebView.createPrintDocumentAdapter`.
- ثبت افزونه بومی در `MainActivity`.
- انتخاب A4 افقی برای کارنامه و A4 عمودی برای آمار.
- انتقال هر دو مسیر چاپ کارنامه و آمار به تابع مشترک `printCurrentDocument`؛ نسخه وب همچنان از `window.print()` استفاده می‌کند.
- افزودن اسکریپت `android:init` برای تولید پروژه Gradle رسمی از نسخه نصب‌شده Capacitor، نصب فایل‌های بومی چاپ، اعمال تنظیمات SDK و اجرای `cap sync`.
- افزودن اسکریپت ساخت APK که wrapper مناسب Windows یا Linux را انتخاب می‌کند.
- اصلاح Workflow ساخت APK و نام Artifact در مستندات.

## اعتبارسنجی انجام‌شده در این محیط

- بررسی ZIP ورودی و استخراج ساختار پروژه.
- بررسی دستی مسیرهای چاپ و تنظیمات Capacitor.
- بررسی کد پل چاپ در برابر الگوی ثبت افزونه محلی Capacitor و APIهای Android Print Framework.
- بررسی نحوی فایل‌های JavaScript با `node --check`.
- بررسی نحوی فایل‌های TypeScript/TSX با TypeScript transpile API.
- بررسی JSON مربوط به `package.json`.

## مواردی که هنوز تأیید نشده‌اند

- نصب وابستگی‌ها و اجرای `npm run verify` انجام نشد؛ دسترسی به npm registry در محیط ساخت با خطای DNS (`EAI_AGAIN`) مواجه شد.
- Android SDK و Gradle در محیط ساخت در دسترس نبودند؛ بنابراین APK واقعی ساخته نشد.
- کامپایل Java افزونه، نصب APK و چاپ روی گوشی فیزیکی هنوز آزمایش نشده است.
- هیچ ادعایی درباره بدون‌خطا بودن APK یا تأیید نهایی چاپ روی دستگاه واقعی مطرح نمی‌شود.

## مسیر تأیید نهایی

در محیطی با اینترنت، Node.js 22، JDK 21 و Android SDK Platform 36:

```bash
npm install
npm run verify
npm run android:init
npm run android:build:debug
```

فایل خروجی مورد انتظار:

`android/app/build/outputs/apk/debug/app-debug.apk`

پیش از نصب نسخه جدید روی گوشی، از اطلاعات برنامه نسخه پشتیبان JSON بگیرید. چون اطلاعات فعلی در فضای محلی برنامه نگهداری می‌شود، حذف داده برنامه یا نصب پاک می‌تواند اطلاعات محلی را از بین ببرد.
