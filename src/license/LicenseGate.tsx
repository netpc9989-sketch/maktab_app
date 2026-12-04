import { useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { fa } from '../domain';
import { getLicenseStore } from './instance';
import { BlockedScreen, ChangePasswordScreen, LoginScreen } from './screens';

const NEEDS_ONLINE_TEXT = {
  grace: 'مدتی است که اپ به اینترنت وصل نشده است. برای ادامه، گوشی را یک‌بار به اینترنت وصل کنید تا اشتراک تأیید شود.',
  clock: 'ساعت یا تاریخ گوشی تغییر کرده است. برای ادامه، گوشی را یک‌بار به اینترنت وصل کنید تا اشتراک تأیید شود.',
} as const;

/** دروازهٔ اشتراک: تا وقتی ورود و اشتراک معتبر نباشد، برنامهٔ اصلی نمایش داده نمی‌شود. */
export default function LicenseGate({ children }: { children: ReactNode }) {
  const store = getLicenseStore();
  const state = useSyncExternalStore(store.subscribe, store.getState);
  useEffect(() => store.start(), [store]);

  if (!state.enabled) return <>{children}</>;
  const { gate, session } = state;

  if (gate.kind === 'login' || !session) return <LoginScreen store={store} />;
  if (gate.kind === 'change-password') return <ChangePasswordScreen store={store} session={session} />;
  if (gate.kind === 'locked') return <BlockedScreen store={store} session={session} kind="locked" message={gate.message} />;
  if (gate.kind === 'needs-online') return <BlockedScreen store={store} session={session} kind="needs-online" message={NEEDS_ONLINE_TEXT[gate.reason]} />;

  const soon = gate.daysLeft !== null && gate.daysLeft <= 14;
  return (
    <>
      {soon && (
        <div role="status" dir="rtl" className="bg-amber-100 px-3 py-1.5 text-center text-xs font-bold text-amber-900">
          {gate.daysLeft === 0 ? 'امروز آخرین روز اشتراک شماست.' : `اشتراک شما ${fa(gate.daysLeft ?? 0)} روز دیگر تمام می‌شود.`} برای تمدید با دفتر شهرستان یا پشتیبانی تماس بگیرید.
        </div>
      )}
      {children}
    </>
  );
}
