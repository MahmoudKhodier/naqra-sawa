package app.naqrasawa.reader;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.service.notification.StatusBarNotification;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.TimeZone;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * One look at the inbox: asks the database (RPC device_inbox, with the anon key and this phone's token) for
 * cheers, nudges and replies newer than the last one shown, and shows them as notifications.
 * Runs from InboxWorker (about every 15 minutes, when online) and from Inbox.checkNow().
 */
final class InboxCheck {
    static final String PREFS = "naqra_inbox";
    static final String CHANNEL = "naqra_inbox";
    private static final int SUMMARY_ID = 7100;
    private static final int MAX_SINGLE = 3; // more than this at once: one summary notification
    /** Sent to device_inbox: this app shows «المجلس» lines (older APKs never send it and get nothing new). */
    static final String CAP_MSGNEW = "msgnew";
    /** Sent too: this app shows «منشن من …» lines (notes64 M); device_inbox then sends `mention` events and leaves those
     *  messages out of the folded «المجلس» counts and of `msgreply`. */
    static final String CAP_MENTION = "mention";
    private static final String MSG_TAG = "naqra_msgnew"; // one notification per circle and book, under this tag
    /** Sent to device_inbox: this app shows private messages' lines (notes64 D; older APKs never send it). */
    static final String CAP_DM = "dm";
    private static final String DM_TAG = "naqra_dm"; // one notification per thread, under this tag

    private InboxCheck() {}

    static String iso(long millis) {
        SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
        f.setTimeZone(TimeZone.getTimeZone("UTC"));
        return f.format(new Date(millis));
    }

    private static final Pattern ISO = Pattern.compile(
            "^(\\d{4})-(\\d\\d)-(\\d\\d)[T ](\\d\\d):(\\d\\d):(\\d\\d)(?:\\.(\\d+))?(Z|[+-]\\d\\d(?::?\\d\\d)?)?$");

    /** An ISO time (the app's "…Z" or the database's "…+00:00", any fraction) in milliseconds; 0 when it is not one. */
    static long millis(String s) {
        if (s == null) return 0;
        Matcher m = ISO.matcher(s.trim());
        if (!m.matches()) return 0;
        Calendar c = Calendar.getInstance(TimeZone.getTimeZone("UTC"), Locale.US);
        c.clear();
        c.set(Integer.parseInt(m.group(1)), Integer.parseInt(m.group(2)) - 1, Integer.parseInt(m.group(3)),
                Integer.parseInt(m.group(4)), Integer.parseInt(m.group(5)), Integer.parseInt(m.group(6)));
        long t = c.getTimeInMillis();
        String frac = m.group(7);
        if (frac != null) t += Integer.parseInt((frac + "00").substring(0, 3));
        String z = m.group(8);
        if (z != null && !"Z".equals(z)) {
            String d = z.replace(":", "");
            int off = Integer.parseInt(d.substring(1, 3)) * 60 + (d.length() >= 5 ? Integer.parseInt(d.substring(3, 5)) : 0);
            t -= (z.charAt(0) == '-' ? -1 : 1) * off * 60000L;
        }
        return t;
    }

    /** The app read «المجلس» up to this time: nothing up to it is shown as new. Never moves the cursor back. */
    static void seenMsgs(Context ctx, String at) {
        long t = millis(at);
        if (t <= 0) return;
        SharedPreferences p = prefs(ctx);
        synchronized (InboxCheck.class) {
            if (t > p.getLong("msince", 0)) p.edit().putLong("msince", t).apply();
        }
    }

    static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static String isoNow() {
        SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
        f.setTimeZone(TimeZone.getTimeZone("UTC"));
        return f.format(new Date());
    }

    static boolean canPost(Context ctx) {
        if (!NotificationManagerCompat.from(ctx).areNotificationsEnabled()) return false;
        return Build.VERSION.SDK_INT < 33
                || ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
    }

    static void ensureChannel(Context ctx, String lang) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL, InboxText.channelName(lang), NotificationManager.IMPORTANCE_DEFAULT);
        ch.setDescription(InboxText.channelDescription(lang));
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm != null) nm.createNotificationChannel(ch); // also renames it when the language changed
    }

    /** {ok, posted, events, limited?, error?}. Never throws. */
    static synchronized JSONObject run(Context ctx) {
        JSONObject out = new JSONObject();
        SharedPreferences p = prefs(ctx);
        try {
            String url = p.getString("url", "");
            String key = p.getString("key", "");
            String token = p.getString("token", "");
            String lang = InboxText.lang(p.getString("lang", "eg"));
            if (!p.getBoolean("on", false) || url.isEmpty() || key.isEmpty() || token.isEmpty()) {
                out.put("ok", false);
                out.put("error", "off");
                return out;
            }
            JSONObject body = new JSONObject();
            body.put("p_token", token);
            body.put("p_since", p.getString("since", isoNow()));
            // «المجلس»: the capability flag and its own cursor (the time of the newest message shown or read)
            long msince = p.getLong("msince", 0);
            body.put("p_caps", new JSONArray().put(CAP_MSGNEW).put(CAP_DM).put(CAP_MENTION));
            if (msince > 0) body.put("p_msince", iso(msince));
            // private messages: their own cursor (the newest line shown); the server leaves out what the app read
            long dsince = p.getLong("dsince", 0);
            if (dsince > 0) body.put("p_dsince", iso(dsince));
            String rpc = url.replaceAll("/+$", "") + "/rest/v1/rpc/device_inbox";
            JSONObject res = null;
            // a database without 20261212064000_dm.sql doesn't know p_dsince, one without 20261204180000_msgnew.sql
            // not p_caps / p_msince either: ask again without them, one step at a time
            String[][] steps = { {}, { "p_dsince" }, { "p_caps", "p_msince" } };
            for (int s = 0; s < steps.length && res == null; s++) {
                boolean changed = s == 0;
                for (String k : steps[s]) if (body.has(k)) { body.remove(k); changed = true; }
                if (!changed) continue;
                try {
                    res = post(rpc, key, body.toString());
                } catch (Exception e) {
                    String m = String.valueOf(e.getMessage());
                    if (s == steps.length - 1 || (!m.contains("PGRST202") && !m.startsWith("HTTP 404"))) throw e;
                }
            }
            if (res == null) res = new JSONObject();
            p.edit().putString("lastCheck", isoNow()).remove("lastError").apply();
            if (res.optBoolean("limited", false)) {
                out.put("ok", true);
                out.put("limited", true);
                out.put("posted", 0);
                return out;
            }
            JSONArray events = res.optJSONArray("events");
            if (events == null) events = new JSONArray();
            JSONArray seen = new JSONArray(p.getString("seen", "[]"));
            List<String> seenIds = new ArrayList<>();
            for (int i = 0; i < seen.length(); i++) seenIds.add(seen.optString(i));
            List<JSONObject> fresh = new ArrayList<>();
            String since = p.getString("since", null);
            for (int i = 0; i < events.length(); i++) {
                JSONObject e = events.optJSONObject(i);
                if (e == null) continue;
                String id = e.optString("id", "");
                String at = e.optString("at", "");
                if (!at.isEmpty()) since = at; // events come oldest first
                if (id.isEmpty() || seenIds.contains(id)) continue;
                seenIds.add(id);
                fresh.add(e);
            }
            while (seenIds.size() > 80) seenIds.remove(0);
            SharedPreferences.Editor ed = p.edit().putString("seen", new JSONArray(seenIds).toString());
            if (since != null) ed.putString("since", since);
            ed.apply();
            int posted = fresh.isEmpty() ? 0 : show(ctx, fresh, lang);
            posted += msgs(ctx, p, res, msince, lang);
            posted += dms(ctx, p, res, dsince, lang);
            out.put("ok", true);
            out.put("events", fresh.size());
            out.put("posted", posted);
        } catch (Exception e) {
            p.edit().putString("lastError", String.valueOf(e.getMessage())).apply();
            try {
                out.put("ok", false);
                out.put("error", String.valueOf(e.getMessage()));
            } catch (Exception ignored) {}
        }
        return out;
    }

    private static JSONObject post(String url, String key, String json) throws Exception {
        if (!url.startsWith("https://") && !url.startsWith("http://localhost") && !url.startsWith("http://10.0.2.2")) throw new Exception("bad url");
        HttpURLConnection con = (HttpURLConnection) new URL(url).openConnection();
        try {
            con.setRequestMethod("POST");
            con.setConnectTimeout(15000);
            con.setReadTimeout(20000);
            con.setUseCaches(false);
            con.setDoOutput(true);
            con.setRequestProperty("Content-Type", "application/json");
            con.setRequestProperty("Accept", "application/json");
            con.setRequestProperty("apikey", key);
            // A legacy anon key is a JWT and also goes in Authorization; a publishable key (sb_publishable_…) is
            // not a JWT and needs only the apikey header (the anon role).
            if (!key.startsWith("sb_")) con.setRequestProperty("Authorization", "Bearer " + key);
            byte[] b = json.getBytes(StandardCharsets.UTF_8);
            try (OutputStream os = con.getOutputStream()) {
                os.write(b);
            }
            int code = con.getResponseCode();
            InputStream in = code >= 400 ? con.getErrorStream() : con.getInputStream();
            String text = read(in);
            if (code >= 400) throw new Exception("HTTP " + code + ": " + text);
            Object v = text.trim().isEmpty() ? new JSONObject() : new org.json.JSONTokener(text).nextValue();
            return v instanceof JSONObject ? (JSONObject) v : new JSONObject();
        } finally {
            con.disconnect();
        }
    }

    private static String read(InputStream in) throws Exception {
        if (in == null) return "";
        try (InputStream s = in; ByteArrayOutputStream bo = new ByteArrayOutputStream()) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = s.read(buf)) > 0) {
                bo.write(buf, 0, n);
                if (bo.size() > 512 * 1024) throw new Exception("answer too large");
            }
            return bo.toString("UTF-8");
        }
    }

    private static String title(JSONObject e, String lang) {
        return InboxText.line(e.optString("kind"), e.optString("from", ""), e.optString("book", ""), e.optInt("wird", 0), lang);
    }

    private static String text(JSONObject e, String lang) {
        String kind = e.optString("kind");
        String t = e.optString("text", "").trim();
        if (("reply".equals(kind) || "msgreply".equals(kind)) && !t.isEmpty()) return t;
        if ("mention".equals(kind)) return ""; // never the words; the title names the book already
        String book = e.optString("book", "").trim();
        if (!book.isEmpty() && !"reply".equals(kind)) return InboxText.quote(book, lang);
        return "";
    }

    /**
     * «المجلس»: one notification per circle and book from the answer's `msgs` ([{circle, bid?, book?, n, at}]), no
     * words, no names, no page. A line still showing for the same book adds up («٥ رسايل جديدة»). Moves the cursor to
     * the newest message. The first look after an update (no cursor yet) starts from the server's time.
     */
    private static int msgs(Context ctx, SharedPreferences p, JSONObject res, long msince, String lang) {
        JSONArray groups = res.optJSONArray("msgs");
        if (groups == null) return 0; // an older database, or nothing asked
        if (msince <= 0) {
            long now = millis(res.optString("now", ""));
            p.edit().putLong("msince", now > 0 ? now : System.currentTimeMillis()).apply();
            return 0;
        }
        long newest = msince;
        List<JSONObject> fresh = new ArrayList<>();
        for (int i = 0; i < groups.length(); i++) {
            JSONObject g = groups.optJSONObject(i);
            if (g == null) continue;
            long at = millis(g.optString("at", ""));
            if (at <= msince || g.optInt("n", 0) <= 0) continue;
            if (at > newest) newest = at;
            fresh.add(g);
        }
        if (newest > msince) p.edit().putLong("msince", newest).apply();
        if (fresh.isEmpty() || !canPost(ctx)) return 0;
        ensureChannel(ctx, lang);
        NotificationManagerCompat nm = NotificationManagerCompat.from(ctx);
        int color = ContextCompat.getColor(ctx, R.color.naqra_lapis);
        List<Integer> showing = new ArrayList<>();
        NotificationManager sys = ctx.getSystemService(NotificationManager.class);
        if (sys != null) {
            try {
                for (StatusBarNotification s : sys.getActiveNotifications()) if (MSG_TAG.equals(s.getTag())) showing.add(s.getId());
            } catch (Exception ignored) {}
        }
        JSONObject counts;
        try {
            counts = new JSONObject(p.getString("mcount", "{}"));
        } catch (Exception e) {
            counts = new JSONObject();
        }
        JSONObject keep = new JSONObject();
        int posted = 0;
        try {
            for (JSONObject g : fresh) {
                String circle = g.optString("circle", "");
                String bid = g.optString("bid", "");
                String book = bid.isEmpty() ? "" : g.optString("book", "").trim();
                int id = (circle + "|" + bid).hashCode() & 0x3fffffff;
                int n = g.optInt("n", 1);
                if (showing.contains(id)) n += counts.optInt(String.valueOf(id), 0);
                keep.put(String.valueOf(id), n);
                NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CHANNEL)
                        .setSmallIcon(R.drawable.ic_stat_naqra)
                        .setColor(color)
                        .setContentTitle(InboxText.msgLine(n, book, lang))
                        .setAutoCancel(true)
                        .setCategory(NotificationCompat.CATEGORY_SOCIAL)
                        .setContentIntent(Launch.pending(ctx, id, "majlis", bid, 0, circle));
                if (!circle.isEmpty()) b.setSubText(circle);
                if (n > 1) b.setNumber(n);
                nm.notify(MSG_TAG, id, b.build());
                posted++;
            }
        } catch (SecurityException se) {
            return posted; // permission taken away between the check and the post
        } catch (Exception ignored) {}
        // counts of the lines still showing, plus the new ones
        for (Integer s : showing) {
            String k = String.valueOf(s);
            if (!keep.has(k) && counts.has(k)) {
                try {
                    keep.put(k, counts.optInt(k, 0));
                } catch (Exception ignored) {}
            }
        }
        p.edit().putString("mcount", keep.toString()).apply();
        return posted;
    }

    /**
     * Private messages: one notification per thread from the answer's `dms` ([{thread, from?, n, at}]), «رسالة خاصة
     * من ⁨سارة⁩», never the words. A tap opens that thread. Moves the cursor to the newest one; the first look after an
     * update (no cursor yet) starts from the server's time.
     */
    private static int dms(Context ctx, SharedPreferences p, JSONObject res, long dsince, String lang) {
        JSONArray lines = res.optJSONArray("dms");
        if (lines == null) return 0; // an older database, or nothing asked
        if (dsince <= 0) {
            long now = millis(res.optString("now", ""));
            p.edit().putLong("dsince", now > 0 ? now : System.currentTimeMillis()).apply();
            return 0;
        }
        long newest = dsince;
        List<JSONObject> fresh = new ArrayList<>();
        for (int i = 0; i < lines.length(); i++) {
            JSONObject g = lines.optJSONObject(i);
            if (g == null || g.optString("thread", "").isEmpty()) continue;
            long at = millis(g.optString("at", ""));
            if (at <= dsince) continue;
            if (at > newest) newest = at;
            fresh.add(g);
        }
        if (newest > dsince) p.edit().putLong("dsince", newest).apply();
        if (fresh.isEmpty() || !canPost(ctx)) return 0;
        ensureChannel(ctx, lang);
        NotificationManagerCompat nm = NotificationManagerCompat.from(ctx);
        int color = ContextCompat.getColor(ctx, R.color.naqra_lapis);
        int posted = 0;
        try {
            for (JSONObject g : fresh) {
                String thread = g.optString("thread", "");
                int id = ("dm|" + thread).hashCode() & 0x3fffffff;
                int n = g.optInt("n", 1);
                NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CHANNEL)
                        .setSmallIcon(R.drawable.ic_stat_naqra)
                        .setColor(color)
                        .setContentTitle(InboxText.dmLine(g.optString("from", ""), lang))
                        .setAutoCancel(true)
                        .setCategory(NotificationCompat.CATEGORY_MESSAGE)
                        .setContentIntent(Launch.pendingDm(ctx, id, thread));
                if (n > 1) b.setNumber(n);
                nm.notify(DM_TAG, id, b.build());
                posted++;
            }
        } catch (SecurityException se) {
            return posted;
        } catch (Exception ignored) {}
        return posted;
    }

    /** A tap: «الجديد ليك»; a mention (id "n:<message>") opens «المجلس» at that message. */
    private static android.app.PendingIntent tap(Context ctx, int nid, JSONObject e) {
        String id = e.optString("id", "");
        String circle = e.optString("circle", "");
        if ("mention".equals(e.optString("kind")) && id.startsWith("n:") && id.length() > 2)
            return Launch.pending(ctx, nid, "majlis", null, 0, circle, id.substring(2));
        return Launch.pending(ctx, nid, "inbox", null, 0, circle);
    }

    private static int show(Context ctx, List<JSONObject> list, String lang) {
        if (!canPost(ctx)) return 0;
        ensureChannel(ctx, lang);
        NotificationManagerCompat nm = NotificationManagerCompat.from(ctx);
        int color = ContextCompat.getColor(ctx, R.color.naqra_lapis);
        try {
            if (list.size() <= MAX_SINGLE) {
                for (JSONObject e : list) {
                    String id = e.optString("id");
                    int nid = 7200 + (id.hashCode() & 0x3fffffff) % 100000;
                    String body = text(e, lang);
                    NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CHANNEL)
                            .setSmallIcon(R.drawable.ic_stat_naqra)
                            .setColor(color)
                            .setContentTitle(title(e, lang))
                            .setAutoCancel(true)
                            .setCategory(NotificationCompat.CATEGORY_SOCIAL)
                            .setContentIntent(tap(ctx, nid, e));
                    String circle = e.optString("circle", "");
                    if (!circle.isEmpty()) b.setSubText(circle);
                    if (!body.isEmpty()) b.setContentText(body).setStyle(new NotificationCompat.BigTextStyle().bigText(body));
                    nm.notify(nid, b.build());
                }
                return list.size();
            }
            NotificationCompat.InboxStyle style = new NotificationCompat.InboxStyle();
            int shown = 0;
            for (int i = list.size() - 1; i >= 0 && shown < 5; i--, shown++) style.addLine(title(list.get(i), lang));
            if (list.size() > shown) style.setSummaryText(InboxText.more(list.size() - shown, lang));
            String sum = InboxText.summary(list.size(), lang);
            String one = list.get(0).optString("circle", ""); // all from one circle: open that one's
            for (JSONObject e : list) if (!one.equals(e.optString("circle", ""))) one = "";
            NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CHANNEL)
                    .setSmallIcon(R.drawable.ic_stat_naqra)
                    .setColor(color)
                    .setContentTitle(sum)
                    .setContentText(title(list.get(list.size() - 1), lang))
                    .setNumber(list.size())
                    .setStyle(style)
                    .setAutoCancel(true)
                    .setCategory(NotificationCompat.CATEGORY_SOCIAL)
                    .setContentIntent(Launch.pending(ctx, SUMMARY_ID, "inbox", null, 0, one));
            nm.notify(SUMMARY_ID, b.build());
            return 1;
        } catch (SecurityException se) {
            return 0; // permission taken away between the check and the post
        }
    }
}
