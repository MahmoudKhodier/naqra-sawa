package app.naqrasawa.reader;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

/**
 * «احفظ في الصور» (pics.js Pics.saveToPhotos): puts one picture into the phone's gallery, in an album («نقرأ سوا»).
 * Android 10+ writes through MediaStore (no permission). Android 9 and below need WRITE_EXTERNAL_STORAGE (declared
 * with maxSdkVersion 28), asked here only then; the file goes to Pictures/<album> and is handed to the media scanner.
 * save({data: base64, mime, name, album}) → {uri}; rejects with code "denied" (no permission) or "failed".
 */
@CapacitorPlugin(
    name = "Gallery",
    permissions = { @Permission(strings = { Manifest.permission.WRITE_EXTERNAL_STORAGE }, alias = "storage") }
)
public class GalleryPlugin extends Plugin {

    @PluginMethod
    public void save(PluginCall call) {
        if (call.getString("data", "").isEmpty()) {
            call.reject("no data", "failed");
            return;
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q && getPermissionState("storage") != PermissionState.GRANTED) {
            requestPermissionForAlias("storage", call, "storageDone");
            return;
        }
        write(call);
    }

    @PermissionCallback
    private void storageDone(PluginCall call) {
        if (getPermissionState("storage") == PermissionState.GRANTED) write(call);
        else call.reject("storage permission denied", "denied");
    }

    private void write(final PluginCall call) {
        final String data = call.getString("data", "");
        final String mime = mimeOf(call.getString("mime", "image/webp"));
        final String name = clean(call.getString("name", ""), "naqra-sawa." + extOf(mime));
        final String album = clean(call.getString("album", ""), "Naqra Sawa");
        new Thread(() -> {
            try {
                byte[] bytes = Base64.decode(data, Base64.DEFAULT);
                if (bytes.length == 0) throw new Exception("empty");
                Uri uri = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q ? viaMediaStore(bytes, mime, name, album) : viaFile(bytes, mime, name, album);
                JSObject r = new JSObject();
                r.put("uri", uri == null ? "" : uri.toString());
                call.resolve(r);
            } catch (Exception e) {
                call.reject(e.getMessage() != null ? e.getMessage() : "save failed", "failed");
            }
        }).start();
    }

    /** Android 10+: a pending row in Pictures/<album>, the bytes, then published. */
    private Uri viaMediaStore(byte[] bytes, String mime, String name, String album) throws Exception {
        ContentResolver cr = getContext().getContentResolver();
        ContentValues v = new ContentValues();
        v.put(MediaStore.Images.Media.DISPLAY_NAME, name);
        v.put(MediaStore.Images.Media.MIME_TYPE, mime);
        v.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/" + album);
        v.put(MediaStore.Images.Media.IS_PENDING, 1);
        Uri coll = MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
        Uri uri = cr.insert(coll, v);
        if (uri == null) throw new Exception("insert failed");
        try (OutputStream out = cr.openOutputStream(uri)) {
            if (out == null) throw new Exception("no stream");
            out.write(bytes);
        } catch (Exception e) {
            cr.delete(uri, null, null);
            throw e;
        }
        ContentValues done = new ContentValues();
        done.put(MediaStore.Images.Media.IS_PENDING, 0);
        cr.update(uri, done, null, null);
        return uri;
    }

    /** Android 9 and below: a file in Pictures/<album> (a free name), then the media scanner adds it to the gallery. */
    @SuppressWarnings("deprecation")
    private Uri viaFile(byte[] bytes, String mime, String name, String album) throws Exception {
        File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES), album);
        if (!dir.exists() && !dir.mkdirs()) throw new Exception("cannot create the album folder");
        File f = new File(dir, name);
        int dot = name.lastIndexOf('.');
        String stem = dot > 0 ? name.substring(0, dot) : name, ext = dot > 0 ? name.substring(dot) : "";
        for (int n = 1; f.exists() && n < 1000; n++) f = new File(dir, stem + " (" + n + ")" + ext);
        try (OutputStream out = new FileOutputStream(f)) {
            out.write(bytes);
        }
        MediaScannerConnection.scanFile(getContext(), new String[] { f.getAbsolutePath() }, new String[] { mime }, null);
        return Uri.fromFile(f);
    }

    private static String mimeOf(String m) {
        if ("image/jpeg".equals(m) || "image/png".equals(m) || "image/webp".equals(m)) return m;
        return "image/webp";
    }

    private static String extOf(String mime) {
        if ("image/jpeg".equals(mime)) return "jpg";
        if ("image/png".equals(mime)) return "png";
        return "webp";
    }

    /** A safe file or folder name: no path separators or control characters, at most 80 characters. */
    static String clean(String s, String fallback) {
        if (s == null) return fallback;
        String t = s.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]+", " ").replaceAll("\\s+", " ").trim();
        while (t.startsWith(".")) t = t.substring(1).trim();
        if (t.length() > 80) t = t.substring(t.length() - 80).trim();
        return t.isEmpty() ? fallback : t;
    }
}
