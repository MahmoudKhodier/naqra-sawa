// Supabase Edge Function: web-push notifications for نقرأ سوا.
//  - {type: "remind"}  (called hourly by pg_cron) → daily reading reminder to people whose chosen hour is now
//                      and who have not read anything today.
//  - {type: "poke", data, circle_id} (called by a trigger when someone sends a cheer/nudge) → notify the target.
//  - {type: "dm", thread, message} (called by a trigger on a new private message) → «رسالة خاصة من ⁨الاسم⁩» to the
//                      other person, never the words; skipped when they muted or blocked that thread or turned theirs off.
//  - {type: "mention", circle, msg} (notes64 M; trigger docs_notify_mention, 20261212070000_mentions.sql, once when the
//                      message goes in) → «منشن من ⁨الاسم⁩ في المجلس» to each member it mentions; never the words;
//                      only to the targets the server decided to push (mention_pushes.pushed, written by the trigger:
//                      not someone who blocked the sender in «خاص», not past 5 an hour from one sender to one target;
//                      the «الجديد ليك» line still shows), none from a chapter's old `hd-` channel.
// A lookup that fails (who muted, blocked or turned theirs off; the push decisions) sends nothing.
// Secrets: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto:…), NOTIFY_SECRET.
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided automatically.
// Deploy with JWT verification off; requests must carry the x-notify-secret header instead.
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2.117.3";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});
webpush.setVapidDetails(
  Deno.env.get("VAPID_SUBJECT") ?? "mailto:admin@example.com",
  Deno.env.get("VAPID_PUBLIC_KEY")!,
  Deno.env.get("VAPID_PRIVATE_KEY")!,
);

type Sub = { endpoint: string; user_id: string; keys: { p256dh: string; auth: string }; remind_hour: number | null; tz: string | null; lang: string | null };

// lang: "eg" (مصري), "ar" (فصحى) or "en"; strings are t(lang, مصري, English, فصحى).
const t = (lang: string | null, eg: string, en: string, ar?: string) => (lang === "en" ? en : lang === "ar" && ar ? ar : eg);

async function send(sub: Sub, payload: Record<string, unknown>) {
  try {
    await webpush.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, JSON.stringify(payload), { TTL: 6 * 3600 });
  } catch (e) {
    const code = (e as { statusCode?: number }).statusCode;
    if (code === 404 || code === 410) await sb.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
    else console.error("push failed", code, (e as Error).message);
  }
}

function localNow(tz: string | null) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: tz || "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(new Date());
  const get = (k: string) => parts.find((p) => p.type === k)?.value ?? "";
  return { day: `${get("year")}-${get("month")}-${get("day")}`, hour: Number(get("hour")) };
}

async function remind() {
  const { data: subs, error } = await sb.from("push_subscriptions").select("*").not("remind_hour", "is", null);
  if (error) throw error;
  const due = (subs as Sub[]).filter((s) => localNow(s.tz).hour === s.remind_hour);
  if (!due.length) return 0;
  const ids = [...new Set(due.map((s) => s.user_id))];
  const { data: profs } = await sb.from("profiles").select("user_id, data").in("user_id", ids);
  const byUser = new Map((profs ?? []).map((p) => [p.user_id, p.data as Record<string, any>]));
  let n = 0;
  for (const s of due) {
    const prof = byUser.get(s.user_id) ?? {};
    const { day } = localNow(s.tz);
    if (prof.days && prof.days[day] > 0) continue; // already read today
    const away = prof.away; // a personal break (notes63 B4-1): the daily reminder pauses
    if (away && typeof away.from === "string" && typeof away.to === "string" && away.from <= day && day <= away.to) continue;
    const streakAtRisk = prof.lastActive && prof.lastActive !== day;
    await send(s, {
      title: t(s.lang, "وردك مستنيك 📖", "Your reading is waiting 📖", "وردك في انتظارك 📖"),
      body: streakAtRisk
        ? t(s.lang, "اقرأ كام صفحة النهارده عشان سلسلتك متقطعش 🔥", "Read a few pages today to keep your streak 🔥", "اقرأ بضع صفحات اليوم حتى لا تنقطع سلسلتك 🔥")
        : t(s.lang, "صفحات قليلة النهارده بتقرّب الحلقة من هدفها.", "A few pages today move the circle closer to its goal.", "صفحات قليلة اليوم تقرّب الحلقة من هدفها."),
      url: "./",
      tag: "daily-reminder",
    });
    n++;
  }
  return n;
}

async function poke(body: { circle_id: string; from?: string; data: Record<string, any> }) {
  const d = { ...(body.data ?? {}), from: body.from }; // sender comes from the server-set updated_by
  if (!d.to || !d.from || d.to === d.from) return 0;
  // Only notify if both people are still in that circle.
  const { data: mem } = await sb.from("circle_members").select("user_id").eq("circle_id", body.circle_id).in("user_id", [d.to, d.from]);
  if ((mem ?? []).length < 2) return 0;
  const { data: prof } = await sb.from("profiles").select("data").eq("user_id", d.from).maybeSingle();
  const name = (prof?.data as Record<string, any>)?.nick || "";
  const { data: subs } = await sb.from("push_subscriptions").select("*").eq("user_id", d.to);
  // «نادي حد من الحلقة» (notes63 B5-3): a cheer with why "join" names the book
  let book = "";
  if (d.kind === "cheer" && d.why === "join" && typeof d.b === "string" && d.b) {
    const { data: bk } = await sb.from("docs").select("data").eq("circle_id", body.circle_id).eq("col", "books").eq("id", d.b).eq("deleted", false).maybeSingle();
    book = String((bk?.data as Record<string, any>)?.title || "");
  }
  for (const s of (subs ?? []) as Sub[]) {
    await send(s, d.kind === "cheer" && d.why === "join"
      ? { title: t(s.lang, `${name}: تعالى نقرا سوا 📖`, `${name}: come read with me 📖`, `${name}: تعالَ نقرأ معًا 📖`), body: book ? `«${book}»` : t(s.lang, "كتاب في الحلقة", "A book in the circle", "كتاب في الحلقة"), url: "./", tag: "join" }
      : d.kind === "cheer"
      ? { title: t(s.lang, `تشجيع من ${name} 👏`, `${name} cheered you on 👏`, `تشجيع من ${name} 👏`), body: t(s.lang, "كمّل كده!", "Keep going!", "واصل على هذا النحو!"), url: "./", tag: "cheer" }
      : { title: t(s.lang, `تذكير من ${name} 👋`, `${name} nudged you 👋`, `تذكير من ${name} 👋`), body: t(s.lang, "الحلقة مستنياك تخلّص الورد.", "The circle is waiting for you to finish the portion.", "الحلقة في انتظارك لتُتمّ الورد."), url: "./", tag: "nudge" });
  }
  return (subs ?? []).length;
}

// A private message (notes64 D): the receiver is worked out here from the thread, never taken from the caller.
async function dm(body: { thread?: string; message?: string }) {
  if (!body.thread || !body.message) return 0;
  const { data: m } = await sb.from("dm_messages").select("id, thread_id, sender, deleted").eq("id", body.message).maybeSingle();
  if (!m || m.deleted || m.thread_id !== body.thread) return 0;
  const { data: th } = await sb.from("dm_threads").select("user_a, user_b").eq("id", m.thread_id).maybeSingle();
  if (!th) return 0;
  const to = th.user_a === m.sender ? th.user_b : th.user_a;
  const { data: st, error: stErr } = await sb.from("dm_state").select("muted, blocked").eq("user_id", to).eq("thread_id", m.thread_id).maybeSingle();
  if (stErr || st?.muted || st?.blocked) return 0;
  const { data: profs, error: pfErr } = await sb.from("profiles").select("user_id, data").in("user_id", [to, m.sender]);
  if (pfErr) return 0;
  const prof = (u: string) => ((profs ?? []).find((p) => p.user_id === u)?.data ?? {}) as Record<string, any>;
  if (prof(to).dmOff === true) return 0;
  const name = String(prof(m.sender).nick || "").trim();
  const { data: subs } = await sb.from("push_subscriptions").select("*").eq("user_id", to);
  for (const s of (subs ?? []) as Sub[]) {
    const who = name ? `\u2068${name}\u2069` : t(s.lang, "حد من الحلقة", "someone in your circle", "أحد من الحلقة");
    await send(s, {
      title: t(s.lang, `رسالة خاصة من ${who}`, `Private message from ${who}`, `رسالة خاصة من ${who}`),
      body: "",
      url: `./?dm=${encodeURIComponent(m.thread_id)}`,
      tag: `dm-${m.thread_id}`,
    });
  }
  return (subs ?? []).length;
}

// notes64 M: the message is read here (nothing from the trigger's caller is trusted): its sender and every target must
// still be members of the circle; never the sender; at most 10; the words never go (the server can't tell how far the
// reader has got, «من غير حرق»). A tap opens that message (./?mj=<id>&c=<circle>, majlis.js).
async function mention(body: { circle?: string; msg?: string }) {
  if (!body.circle || !body.msg) return 0;
  const { data: doc } = await sb.from("docs").select("data, deleted").eq("circle_id", body.circle).eq("col", "msgs").eq("id", body.msg).maybeSingle();
  if (!doc || doc.deleted) return 0;
  const d = (doc.data ?? {}) as Record<string, any>;
  if (/^hd-/.test(String(d.ch || ""))) return 0;
  const from = typeof d.by === "string" ? d.by.toLowerCase() : "";
  if (!from) return 0;
  // the server's decision per target (20261212070000_mentions.sql: block and 5 an hour, made when the message went in)
  const { data: pushes, error: puErr } = await sb.from("mention_pushes").select("target").eq("circle_id", body.circle).eq("msg", body.msg).eq("pushed", true);
  if (puErr) return 0;
  const want = [...new Set((pushes ?? []).map((x) => String(x.target).toLowerCase()).filter((u) => u && u !== from))].slice(0, 10);
  if (!want.length) return 0;
  const { data: mem, error: memErr } = await sb.from("circle_members").select("user_id").eq("circle_id", body.circle).in("user_id", [from, ...want]);
  if (memErr) return 0;
  const inCircle = new Set((mem ?? []).map((m) => m.user_id as string));
  if (!inCircle.has(from)) return 0;
  const to = want.filter((u) => inCircle.has(u));
  if (!to.length) return 0;
  const { data: prof } = await sb.from("profiles").select("data").eq("user_id", from).maybeSingle();
  const name = String((prof?.data as Record<string, any>)?.nick || "").trim();
  // tagged with a book: «في مجلس «الكتاب»»
  const ref = d.ref && typeof d.ref === "object" ? d.ref : {};
  const bid = typeof ref.b === "string" && ref.b ? ref.b : typeof d.b === "string" && d.b !== "_c" ? d.b : "";
  let book = "";
  if (bid) {
    const { data: bk } = await sb.from("docs").select("data").eq("circle_id", body.circle).eq("col", "books").eq("id", bid).eq("deleted", false).maybeSingle();
    book = String((bk?.data as Record<string, any>)?.title || "").trim();
  }
  const { data: subs } = await sb.from("push_subscriptions").select("*").in("user_id", to);
  const url = `./?mj=${encodeURIComponent(body.msg)}&c=${encodeURIComponent(body.circle)}`;
  for (const s of (subs ?? []) as Sub[]) {
    const who = name || t(s.lang, "حد", "Someone", "أحد");
    const n = `\u2068${who}\u2069`;
    await send(s, {
      title: book
        ? t(s.lang, `منشن من ${n} في مجلس «${book}»`, `Mention from ${who} in the Majlis of “${book}”`, `إشارة من ${n} في مجلس «${book}»`)
        : t(s.lang, `منشن من ${n} في المجلس`, `Mention from ${who} in the Majlis`, `إشارة من ${n} في المجلس`),
      body: "",
      url,
      tag: `mention-${body.msg}`,
    });
  }
  return (subs ?? []).length;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("method not allowed", { status: 405 });
  const secret = Deno.env.get("NOTIFY_SECRET");
  if (!secret || req.headers.get("x-notify-secret") !== secret) return new Response("forbidden", { status: 403 });
  try {
    const body = await req.json();
    const sent = body.type === "remind" ? await remind() : body.type === "poke" ? await poke(body) : body.type === "dm" ? await dm(body) : body.type === "mention" ? await mention(body) : 0;
    return Response.json({ ok: true, sent });
  } catch (e) {
    console.error(e);
    return Response.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
});
