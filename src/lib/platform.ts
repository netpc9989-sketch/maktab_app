import { Capacitor, registerPlugin } from '@capacitor/core';

interface NativePrintPlugin {
  print(options: { jobName: string; orientation: 'portrait' | 'landscape' }): Promise<void>;
}

interface NativeFilePlugin {
  save(options: { fileName: string; mime: string; base64: string }): Promise<{ uri: string; location: string }>;
  open(options: { uri: string; mime: string }): Promise<void>;
  share(options: { uri: string; mime: string; fileName: string }): Promise<void>;
}

const NativePrint = registerPlugin<NativePrintPlugin>('NativePrint');
const NativeFile = registerPlugin<NativeFilePlugin>('NativeFile');

const isAndroidApp = (): boolean => Capacitor.getPlatform() === 'android';
const isMobileBrowser = (): boolean => typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

export type SaveResult = {
  fileName: string;
  mime: string;
  /** How the file left the app. */
  method: 'android-downloads' | 'share-sheet' | 'browser-download';
  /** Human readable place where the user can find the file. */
  location: string;
  /** Native content URI (Android only); lets the user open or share the file afterwards. */
  uri?: string;
  cancelled?: boolean;
};

export const FILE_SAVED_EVENT = 'maktab-file-saved';

function frames(count = 2): Promise<void> {
  return new Promise((resolve) => {
    const step = (left: number) => requestAnimationFrame(() => (left <= 1 ? resolve() : step(left - 1)));
    step(count);
  });
}

/**
 * Printing always happens on a light, white sheet — whatever appearance mode the screen is using —
 * and the page orientation is injected as a plain @page rule so every engine (desktop browsers,
 * Android WebView) honours it. Returns a function that restores the screen appearance.
 */
function beginPrintSession(orientation: 'portrait' | 'landscape', marginMm = 8): () => void {
  const root = document.documentElement;
  const hadDark = root.classList.contains('dark');
  const previousMode = root.dataset.mode;
  root.classList.remove('dark');
  root.dataset.mode = 'light';
  root.dataset.printing = 'true';
  const style = document.createElement('style');
  style.id = 'maktab-print-page';
  style.textContent = `@page { size: A4 ${orientation}; margin: ${marginMm}mm; @bottom-center { content: counter(page) ' / ' counter(pages); font-family: 'Vazirmatn Variable', Vazirmatn, sans-serif; font-size: 8pt; color: #64748b; } }`;
  document.head.append(style);
  let restored = false;
  return () => {
    if (restored) return;
    restored = true;
    style.remove();
    delete root.dataset.printing;
    if (previousMode) root.dataset.mode = previousMode;
    else delete root.dataset.mode;
    if (hadDark) root.classList.add('dark');
  };
}

/**
 * Opens the platform print flow.
 * Android uses the native PrintManager because WebView does not expose
 * window.print() as a reliable system print action in a Capacitor app.
 */
export async function printCurrentDocument(
  jobName = document.title,
  orientation: 'portrait' | 'landscape' = 'portrait',
): Promise<void> {
  if (document.fonts?.ready) {
    await document.fonts.ready;
  }
  const restore = beginPrintSession(orientation);
  try {
    // Let React commit the selected report and let the browser finish layout.
    await frames(2);

    if (isAndroidApp()) {
      try {
        await Promise.race([
          NativePrint.print({ jobName, orientation }),
          new Promise<void>((resolve) => window.setTimeout(resolve, 10 * 60 * 1000)),
        ]);
        return;
      } catch (error) {
        // An older APK without the native bridge falls through to window.print().
        if (!(error instanceof Error) || !/not implemented|UNIMPLEMENTED/i.test(error.message)) throw error;
      }
    }

    await new Promise<void>((resolve) => {
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        window.removeEventListener('afterprint', finish);
        resolve();
      };
      window.addEventListener('afterprint', finish);
      window.print();
      // Desktop browsers block inside print(); mobile browsers return at once, so they wait for afterprint.
      if (!isMobileBrowser()) window.setTimeout(finish, 300);
      else window.setTimeout(finish, 60_000);
    });
  } finally {
    restore();
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error ?? new Error('خواندن فایل ممکن نیست.'));
    reader.onload = () => {
      const text = String(reader.result ?? '');
      resolve(text.slice(text.indexOf(',') + 1));
    };
    reader.readAsDataURL(blob);
  });
}

function announce(result: SaveResult): SaveResult {
  try {
    window.dispatchEvent(new CustomEvent<SaveResult>(FILE_SAVED_EVENT, { detail: result }));
  } catch { /* The save already succeeded; the notification is only a convenience. */ }
  return result;
}

/**
 * Saves a file where the user can actually find it and reports that place.
 *  - Android app: Downloads/مدیریت مکاتب (visible in the Files app) with open/share actions.
 *  - Mobile browsers: the system share sheet (Save to Files, Drive, WhatsApp, ...).
 *  - Desktop browsers: a normal download into the browser's downloads folder.
 */
export async function saveFile(blob: Blob, fileName: string): Promise<SaveResult> {
  const mime = blob.type || 'application/octet-stream';

  if (isAndroidApp()) {
    try {
      const saved = await NativeFile.save({ fileName, mime, base64: await blobToBase64(blob) });
      return announce({ fileName, mime, method: 'android-downloads', location: saved.location, uri: saved.uri });
    } catch (error) {
      if (!(error instanceof Error) || !/not implemented|UNIMPLEMENTED/i.test(error.message)) throw error;
      // Older APK without the file bridge: continue with the web fallbacks below.
    }
  }

  const file = new File([blob], fileName, { type: mime });
  if (isMobileBrowser() && typeof navigator !== 'undefined' && 'canShare' in navigator && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: fileName });
      return announce({ fileName, mime, method: 'share-sheet', location: 'از منوی اشتراک‌گذاری مقصد را انتخاب کنید' });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return { fileName, mime, method: 'share-sheet', location: '', cancelled: true };
      }
      // Sharing failed for another reason: fall back to a normal download.
    }
  }

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return announce({ fileName, mime, method: 'browser-download', location: 'پوشهٔ «دانلودها»ی مرورگر (Downloads)' });
}

export async function openSavedFile(result: SaveResult): Promise<void> {
  if (!result.uri) return;
  await NativeFile.open({ uri: result.uri, mime: result.mime });
}

export async function shareSavedFile(result: SaveResult): Promise<void> {
  if (!result.uri) return;
  await NativeFile.share({ uri: result.uri, mime: result.mime, fileName: result.fileName });
}

export async function shareOrDownloadText(
  text: string,
  fileName: string,
  mime = 'text/plain;charset=utf-8',
): Promise<void> {
  await saveFile(new Blob([text], { type: mime }), fileName);
}
