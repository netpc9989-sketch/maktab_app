import packageInfo from '../../package.json';
import { currentYear } from '../domain';
import { wipeAllData } from '../storage';
import { createApi } from './api';
import { LICENSE_ENABLED, PANEL_URL } from './config';
import { describeDevice } from './gate';
import { browserStorage, LicenseStore } from './store';

let instance: LicenseStore | null = null;

/** نمونهٔ یکتای مدیر اشتراک برای کل برنامه. */
export function getLicenseStore(): LicenseStore {
  if (!instance) {
    instance = new LicenseStore({
      storage: browserStorage,
      now: () => Date.now(),
      api: LICENSE_ENABLED ? createApi(PANEL_URL, (url, init) => fetch(url, init)) : null,
      enabled: LICENSE_ENABLED,
      appVersion: packageInfo.version,
      deviceLabel: describeDevice(typeof navigator === 'undefined' ? '' : navigator.userAgent),
      fallbackYear: currentYear,
      wipe: wipeAllData,
    });
  }
  return instance;
}
