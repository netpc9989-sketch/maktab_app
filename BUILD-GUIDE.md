# راهنمای نصب، بررسی و ساخت مدیریت مکاتب

## نیازمندی‌ها

- Windows 10/11 یا Linux/macOS
- Node.js نسخه ۲۲ یا جدیدتر
- npm نسخه همراه Node.js
- برای APK: Android Studio یا Android SDK، JDK 21 و SDK Platform/Build Tools 36

## نصب و بررسی پروژه

در CMD ویندوز یا ترمینال، به پوشه اصلی پروژه بروید:

```bat
npm install
npm run verify
```

فرمان `verify` به‌ترتیب TypeScript، ESLint، تست‌های Vitest و Production Build را اجرا می‌کند. تا وقتی هر چهار مرحله موفق نشده‌اند، نسخه را برای استفاده نهایی تأییدشده تلقی نکنید.

## اجرای نسخه وب

```bat
npm run dev
```

برای خروجی استقرار وب:

```bat
npm run build
```

فایل‌های انتشار در پوشه `dist` قرار می‌گیرند. برای cPanel، محتویات `dist` را در ریشه دامنه یا پوشه مقصد بارگذاری کنید. اگر برنامه در زیرپوشه منتشر می‌شود، تنظیم مسیر نسبی `base: './'` را تغییر ندهید.

## ساخت APK آزمایشی در Windows CMD

```bat
npm install
npm run verify
npm run android:init
npm run android:build:debug
```

خروجی مورد انتظار:

```text
android\app\build\outputs\apk\debug\app-debug.apk
```

اگر دستور `android:init` اجرا شود، پوشه Gradle با نسخه نصب‌شده Capacitor تولید می‌شود و کد پل چاپ بومی از `android/app/src/main/java/ir/qasrqand/maktabmanagement` نصب خواهد شد.

## نصب APK روی گوشی

1. فایل `app-debug.apk` را به گوشی منتقل کنید.
2. فایل را باز کرده و اجازه نصب برنامه از منبع مورد استفاده را فقط در صورت نیاز فعال کنید.
3. نسخه را نصب و اجرا کنید.
4. چاپ را با یک گزارش آزمایشی کوتاه بررسی کنید.
5. پیش از نصب روی دستگاه دارای اطلاعات واقعی، از داخل برنامه نسخه پشتیبان JSON بگیرید.

## ساخت روی Android Studio

```bat
npm install
npm run build
npm run android:init
npm run android:sync
npm run android:open
```

سپس در Android Studio از مسیر Build > Build Bundle(s) / APK(s) > Build APK(s) استفاده کنید.

## ساخت Release

APK مربوط به `assembleDebug` برای آزمایش است. برای انتشار عمومی باید signing config و کلید Release اختصاصی ساخته شود. فایل keystore، رمز آن و کلیدهای امضا را داخل پروژه، ZIP یا مخزن Git قرار ندهید. نسخه Release باید جداگانه امضا و روی دستگاه واقعی آزمایش شود.

## پشتیبان‌گیری و انتقال

1. در برنامه به تنظیمات بروید.
2. «دریافت پشتیبان» را اجرا کنید.
3. فایل JSON ایجادشده را در محل امن نگهداری کنید.
4. در دستگاه مقصد، برنامه را نصب کنید و از «بازیابی» فایل را انتخاب کنید.
5. جایگزینی اطلاعات فعلی نیازمند تأیید است و یک نسخه از داده‌های فعلی پیش از بازیابی نگهداری می‌شود.

حذف داده برنامه، پاک‌کردن داده سایت مرورگر یا نصب پاک ممکن است مخزن محلی را حذف کند. نسخه پشتیبان منظم ضروری است.

## نکته درباره package-lock.json

در این تحویل، `package-lock.json` تولید نشده است؛ نصب npm در محیط آماده‌سازی کامل نشد. در اولین محیط دارای اتصال سالم به npm registry، `npm install` را اجرا کنید، lockfile ایجادشده را در کنار پروژه نگه دارید و سپس `npm ci` را برای نصب‌های تکراری به‌کار ببرید.
