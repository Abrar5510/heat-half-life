// Display helpers: units, durations, clock times, escaping. The engine works in °C and m/s;
// everything the person sees goes through here.

export const toDisp = (c, unit) => (unit === 'F' ? (c * 9) / 5 + 32 : c);
export const fromDisp = (v, unit) => (unit === 'F' ? ((v - 32) * 5) / 9 : v);
export const fmtTemp = (c, unit) => `${Math.round(toDisp(c, unit))}°${unit}`;
export const windText = (ms, unit) => (unit === 'F' ? `${Math.round(ms * 2.237)} mph` : `${Math.round(ms * 3.6)} km/h`);

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = s => String(s).replace(/[&<>"']/g, ch => ENTITIES[ch]);

/** 0.4 → "24 min"; 6.4 → "6 h 24 min". compact → "6h 24m". */
export function dur(hours, compact = false) {
  if (hours <= 0) return 'now';
  const total = Math.round(hours * 60);
  const h = Math.floor(total / 60);
  const m = total % 60;
  const [H, M] = compact ? ['h', 'm'] : [' h', ' min'];
  return h ? `${h}${H}${m ? ` ${m}${M}` : ''}` : `${m}${M}`;
}

/** {worst, best} hours → "6 h 24 min to 13 h 2 min", "not within 72 h", or "already". */
export function range({ worst, best }, windowHours, compact = false) {
  if (worst === null) return `not within ${windowHours} h`;
  if (worst === 0) return 'already';
  return best === null ? `${dur(worst, compact)} or later` : `${dur(worst, compact)} to ${dur(best, compact)}`;
}

/** The local clock time `hours` after hour 0, e.g. "Mon 7:24 AM". Hour 0 is `origin` when set (live: the minute the
 *  answer appeared), else the first weather hour. Times are local ISO strings. */
export function clockAt(weather, hours) {
  const t = new Date(Date.parse(`${weather.origin ?? weather.times[0]}:00Z`) + Math.round(hours * 60) * 60000);
  return t.toLocaleString('en-US', { timeZone: 'UTC', weekday: 'short', hour: 'numeric', minute: '2-digit' });
}

/** Short axis label: "Mon 6 PM". */
export function hourLabel(weather, hours) {
  return clockAt(weather, hours).replace(':00', '');
}
