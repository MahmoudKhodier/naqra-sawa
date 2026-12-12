package app.naqrasawa.reader;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;

import com.getcapacitor.JSObject;

/**
 * Where a notification or the widget asks the app to open: extras on the intent that starts MainActivity,
 * read once by the web side through Inbox.takeLaunch() (and the "launch" event).
 *   naqra_open = "inbox" | "home" | "book" | "majlis"; naqra_book = book id, naqra_page = page (for "book");
 *   naqra_circle = the circle's name (for "inbox" and "majlis": the app opens that circle's «الجديد ليك» or
 *   «المجلس»); for "majlis" naqra_book (optional) = the book whose messages «المجلس» opens on, naqra_msg (optional,
 *   a mention, notes64 M) = the message «المجلس» opens at.
 *   "dm": naqra_thread = the private messages' thread to open (any circle: threads belong to two people).
 */
final class Launch {
    static final String OPEN = "naqra_open";
    static final String BOOK = "naqra_book";
    static final String PAGE = "naqra_page";
    static final String CIRCLE = "naqra_circle";
    static final String THREAD = "naqra_thread";
    static final String MSG = "naqra_msg";

    private static JSObject pending;

    private Launch() {}

    static Intent intent(Context ctx, String open, String book, int page, String circle) {
        Intent i = new Intent(ctx, MainActivity.class);
        i.setAction("app.naqrasawa.reader.OPEN_" + open);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        i.putExtra(OPEN, open);
        if (book != null && !book.isEmpty()) i.putExtra(BOOK, book);
        if (page > 0) i.putExtra(PAGE, page);
        if (circle != null && !circle.isEmpty()) i.putExtra(CIRCLE, circle);
        return i;
    }

    static PendingIntent pending(Context ctx, int requestCode, String open, String book, int page) {
        return pending(ctx, requestCode, open, book, page, null);
    }

    static PendingIntent pending(Context ctx, int requestCode, String open, String book, int page, String circle) {
        return pending(ctx, requestCode, open, book, page, circle, null);
    }

    static PendingIntent pending(Context ctx, int requestCode, String open, String book, int page, String circle, String msg) {
        Intent i = intent(ctx, open, book, page, circle);
        if (msg != null && !msg.isEmpty()) i.putExtra(MSG, msg);
        return PendingIntent.getActivity(ctx, requestCode, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static PendingIntent pendingDm(Context ctx, int requestCode, String thread) {
        Intent i = intent(ctx, "dm", null, 0, null);
        i.setAction("app.naqrasawa.reader.OPEN_dm_" + requestCode); // one intent per thread (extras alone don't make them differ)
        i.putExtra(THREAD, thread);
        return PendingIntent.getActivity(ctx, requestCode, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Remembers the intent's target (and removes it from the intent so it is used once). */
    static synchronized JSObject capture(Intent i) {
        if (i == null || !i.hasExtra(OPEN)) return null;
        JSObject o = new JSObject();
        o.put("open", i.getStringExtra(OPEN));
        String b = i.getStringExtra(BOOK);
        if (b != null) o.put("book", b);
        int p = i.getIntExtra(PAGE, 0);
        if (p > 0) o.put("page", p);
        String c = i.getStringExtra(CIRCLE);
        if (c != null) o.put("circle", c);
        String t = i.getStringExtra(THREAD);
        if (t != null) o.put("thread", t);
        String m = i.getStringExtra(MSG);
        if (m != null) o.put("msg", m);
        i.removeExtra(OPEN);
        i.removeExtra(BOOK);
        i.removeExtra(PAGE);
        i.removeExtra(CIRCLE);
        i.removeExtra(THREAD);
        i.removeExtra(MSG);
        pending = o;
        return o;
    }

    static synchronized JSObject take() {
        JSObject o = pending;
        pending = null;
        return o;
    }
}
