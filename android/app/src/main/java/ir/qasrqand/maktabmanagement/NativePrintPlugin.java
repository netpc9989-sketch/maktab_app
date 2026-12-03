package ir.qasrqand.maktabmanagement;

import android.app.Activity;
import android.content.Context;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.webkit.WebView;

import java.util.concurrent.atomic.AtomicBoolean;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "NativePrint")
public final class NativePrintPlugin extends Plugin {

    @PluginMethod
    public void print(PluginCall call) {
        final String requestedName = call.getString("jobName", "مدیریت مکاتب");
        final String jobName = sanitizeJobName(requestedName);
        final String orientation = call.getString("orientation", "portrait");
        final Activity activity = getActivity();

        activity.runOnUiThread(() -> {
            try {
                WebView webView = getBridge().getWebView();
                if (webView == null) {
                    call.reject("نمایشگر برنامه برای چاپ آماده نیست.");
                    return;
                }

                PrintManager printManager =
                    (PrintManager) activity.getSystemService(Context.PRINT_SERVICE);
                if (printManager == null) {
                    call.reject("سرویس چاپ اندروید در دسترس نیست.");
                    return;
                }

                final PrintDocumentAdapter delegate = webView.createPrintDocumentAdapter(jobName);
                final AtomicBoolean finished = new AtomicBoolean(false);
                // Resolve only when the print dialog closes so the app can restore its screen appearance afterwards.
                PrintDocumentAdapter adapter = new PrintDocumentAdapter() {
                    @Override public void onStart() { delegate.onStart(); }
                    @Override public void onLayout(PrintAttributes oldAttributes, PrintAttributes newAttributes, CancellationSignal signal, LayoutResultCallback callback, Bundle extras) {
                        delegate.onLayout(oldAttributes, newAttributes, signal, callback, extras);
                    }
                    @Override public void onWrite(PageRange[] pages, ParcelFileDescriptor destination, CancellationSignal signal, WriteResultCallback callback) {
                        delegate.onWrite(pages, destination, signal, callback);
                    }
                    @Override public void onFinish() {
                        delegate.onFinish();
                        if (finished.compareAndSet(false, true)) call.resolve();
                    }
                };
                PrintAttributes attributes = new PrintAttributes.Builder()
                    .setMediaSize("landscape".equals(orientation)
                        ? PrintAttributes.MediaSize.ISO_A4.asLandscape()
                        : PrintAttributes.MediaSize.ISO_A4)
                    .setResolution(new PrintAttributes.Resolution(
                        "maktab_print", "Maktab Print", 300, 300
                    ))
                    .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                    .build();

                printManager.print(jobName, adapter, attributes);
            } catch (Exception exception) {
                call.reject("باز کردن پنجره چاپ اندروید ناموفق بود.", exception);
            }
        });
    }

    private String sanitizeJobName(String value) {
        if (value == null || value.trim().isEmpty()) {
            return "مدیریت مکاتب";
        }
        String cleaned = value.replaceAll("[\\r\\n\\t]", " ").trim();
        return cleaned.length() > 80 ? cleaned.substring(0, 80) : cleaned;
    }
}
