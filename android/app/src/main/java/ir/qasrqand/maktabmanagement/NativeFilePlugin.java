package ir.qasrqand.maktabmanagement;

import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;

import androidx.core.content.FileProvider;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.JSObject;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;

/**
 * Saves exported files (Excel, backups, CSV) into the public Downloads folder so the user can find
 * them in any file manager, and lets the app open or share them afterwards.
 */
@CapacitorPlugin(name = "NativeFile")
public final class NativeFilePlugin extends Plugin {
    private static final String FOLDER = "مدیریت مکاتب";

    @PluginMethod
    public void save(PluginCall call) {
        final String fileName = sanitize(call.getString("fileName", "file"));
        final String mime = call.getString("mime", "application/octet-stream");
        final String base64 = call.getString("base64");
        if (base64 == null) {
            call.reject("محتوای فایل خالی است.");
            return;
        }
        try {
            final byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
            final Context context = getContext();
            final Uri uri;
            final String location;

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentResolver resolver = context.getContentResolver();
                ContentValues values = new ContentValues();
                values.put(MediaStore.MediaColumns.DISPLAY_NAME, fileName);
                values.put(MediaStore.MediaColumns.MIME_TYPE, mime);
                values.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/" + FOLDER);
                values.put(MediaStore.MediaColumns.IS_PENDING, 1);
                uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (uri == null) throw new IOException("ایجاد فایل در پوشه دانلودها ممکن نشد.");
                try (OutputStream out = resolver.openOutputStream(uri)) {
                    if (out == null) throw new IOException("نوشتن فایل ممکن نشد.");
                    out.write(bytes);
                }
                values.clear();
                values.put(MediaStore.MediaColumns.IS_PENDING, 0);
                resolver.update(uri, values, null, null);
                location = "پوشهٔ Download ‹ " + FOLDER + " (برنامهٔ «فایل‌ها» یا «Files»)";
            } else {
                File base = context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                if (base == null) base = context.getFilesDir();
                File folder = new File(base, FOLDER);
                if (!folder.exists() && !folder.mkdirs()) throw new IOException("ایجاد پوشه ممکن نشد.");
                File file = uniqueFile(folder, fileName);
                try (FileOutputStream out = new FileOutputStream(file)) {
                    out.write(bytes);
                }
                uri = FileProvider.getUriForFile(context, context.getPackageName() + ".fileprovider", file);
                location = "حافظهٔ برنامه ‹ Download ‹ " + FOLDER + " (از دکمهٔ «ارسال» استفاده کنید)";
            }

            JSObject result = new JSObject();
            result.put("uri", uri.toString());
            result.put("location", location);
            call.resolve(result);
        } catch (Exception exception) {
            call.reject("ذخیره فایل ناموفق بود: " + exception.getMessage(), exception);
        }
    }

    @PluginMethod
    public void open(PluginCall call) {
        final String uriText = call.getString("uri");
        final String mime = call.getString("mime", "*/*");
        if (uriText == null) {
            call.reject("نشانی فایل مشخص نیست.");
            return;
        }
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(Uri.parse(uriText), mime);
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            getActivity().startActivity(intent);
            call.resolve();
        } catch (ActivityNotFoundException exception) {
            call.reject("برنامه‌ای برای باز کردن این فایل نصب نیست. از «ارسال / اشتراک» استفاده کنید.");
        } catch (Exception exception) {
            call.reject("باز کردن فایل ناموفق بود.", exception);
        }
    }

    @PluginMethod
    public void share(PluginCall call) {
        final String uriText = call.getString("uri");
        final String mime = call.getString("mime", "*/*");
        final String fileName = call.getString("fileName", "file");
        if (uriText == null) {
            call.reject("نشانی فایل مشخص نیست.");
            return;
        }
        try {
            Intent intent = new Intent(Intent.ACTION_SEND);
            intent.setType(mime);
            intent.putExtra(Intent.EXTRA_STREAM, Uri.parse(uriText));
            intent.putExtra(Intent.EXTRA_SUBJECT, fileName);
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            Intent chooser = Intent.createChooser(intent, fileName);
            chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getActivity().startActivity(chooser);
            call.resolve();
        } catch (Exception exception) {
            call.reject("اشتراک‌گذاری فایل ناموفق بود.", exception);
        }
    }

    private static File uniqueFile(File folder, String name) {
        File file = new File(folder, name);
        if (!file.exists()) return file;
        int dot = name.lastIndexOf('.');
        String stem = dot > 0 ? name.substring(0, dot) : name;
        String extension = dot > 0 ? name.substring(dot) : "";
        int counter = 1;
        while (file.exists()) {
            file = new File(folder, stem + " (" + counter + ")" + extension);
            counter += 1;
        }
        return file;
    }

    private static String sanitize(String value) {
        if (value == null || value.trim().isEmpty()) return "file";
        String cleaned = value.replaceAll("[\\\\/:*?\"<>|\\r\\n\\t]", "-").trim();
        return cleaned.length() > 120 ? cleaned.substring(0, 120) : cleaned;
    }
}
