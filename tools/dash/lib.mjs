// Shared helpers for the dashboard: Cairo dates and Arabic numbers, sizes and "how long ago".
const DAY = 86400000;
const CAIRO = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' });
export const cairoDay = (t) => (t == null || t === '' ? null : CAIRO.format(new Date(/^\d{4}-\d\d-\d\d$/.test(t) ? t + 'T12:00:00Z' : t)));
export const addDays = (day, n) => { const t = new Date(day + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
export const dayDiff = (a, b) => Math.round((Date.parse(a + 'T12:00:00Z') - Date.parse(b + 'T12:00:00Z')) / DAY);
// weeks start on Saturday, as in the app's calendar
export const weekStart = (day) => { const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 1) % 7)); return d.toISOString().slice(0, 10); };

const nf = new Intl.NumberFormat('ar-EG');
const nf1 = new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 1 });
export const num = (x) => (x == null || x === '' || !isFinite(+x) ? '—' : nf.format(Math.round(+x)));
export const num1 = (x) => (x == null || !isFinite(+x) ? '—' : nf1.format(+x));
export const pctAr = (f) => (f == null || !isFinite(f) ? '—' : nf.format(Math.round(f * 100)) + '٪');

export const bytesAr = (b) => {
  if (b == null || !isFinite(+b)) return '—';
  b = +b;
  if (b >= 1024 ** 3) return nf1.format(b / 1024 ** 3) + ' جيجا';
  if (b >= 1024 ** 2) return nf1.format(b / 1024 ** 2) + ' ميجا';
  if (b >= 1024) return num(b / 1024) + ' كيلو';
  return num(b) + ' بايت';
};

export const agoAr = (days) => {
  if (days == null || !isFinite(days)) return '—';
  if (days <= 0) return 'النهارده';
  if (days === 1) return 'امبارح';
  if (days === 2) return 'من يومين';
  if (days <= 10) return `من ${num(days)} أيام`;
  if (days < 30) return `من ${num(days)} يوم`;
  const mo = Math.round(days / 30);
  if (days < 365) return mo <= 1 ? 'من شهر' : mo === 2 ? 'من شهرين' : `من ${num(mo)} شهور`;
  const y = Math.floor(days / 365);
  return y === 1 ? 'من سنة' : y === 2 ? 'من سنتين' : `من ${num(y)} سنين`;
};

export const hoursAgoAr = (ms) => {
  if (ms == null || !isFinite(ms)) return '—';
  const h = Math.floor(ms / 3600000);
  if (h < 1) return 'من أقل من ساعة';
  if (h === 1) return 'من ساعة';
  if (h === 2) return 'من ساعتين';
  if (h <= 10) return `من ${num(h)} ساعات`;
  if (h < 24) return `من ${num(h)} ساعة`;
  return agoAr(Math.floor(h / 24));
};

const dFmt = new Intl.DateTimeFormat('ar-EG', { timeZone: 'Africa/Cairo', day: 'numeric', month: 'long', year: 'numeric' });
const dShort = new Intl.DateTimeFormat('ar-EG', { timeZone: 'Africa/Cairo', day: 'numeric', month: 'short' });
const dMonth = new Intl.DateTimeFormat('ar-EG', { timeZone: 'Africa/Cairo', month: 'short' });
const dFull = new Intl.DateTimeFormat('ar-EG', { timeZone: 'Africa/Cairo', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const asDate = (t) => new Date(/^\d{4}-\d\d-\d\d$/.test(t) ? t + 'T12:00:00Z' : t);
export const dateAr = (t) => (t ? dFmt.format(asDate(t)) : '—');
export const dateShortAr = (t) => (t ? dShort.format(asDate(t)) : '—');
export const monthAr = (t) => (t ? dMonth.format(asDate(t)) : '');
export const dateTimeAr = (t) => (t ? dFull.format(asDate(t)) : '—');

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
