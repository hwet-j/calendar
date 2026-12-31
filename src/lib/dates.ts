import { lunarToSolar, solarToLunar } from './lunar';
import { parseRule } from './rrule';
import type { CalEvent, Occurrence } from './types';

export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes());
export const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

export const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** 월 달력 그리드(일요일 시작, 항상 6주) */
export function monthGrid(year: number, month: number): Date[] {
  const first = new Date(year, month, 1);
  const start = new Date(year, month, 1 - first.getDay());
  return Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
}

/** 날짜 배열을 7일(일~토) 단위 주로 나눔 */
export function chunkWeeks(days: Date[]): Date[][] {
  const out: Date[][] = [];
  for (let i = 0; i < days.length; i += 7) out.push(days.slice(i, i + 7));
  return out;
}

function shift(d: Date, repeat: CalEvent['repeat'], n: number): Date {
  const r = new Date(d);
  if (repeat === 'daily') r.setDate(r.getDate() + n);
  else if (repeat === 'weekly') r.setDate(r.getDate() + 7 * n);
  else if (repeat === 'monthly') {
    const day = d.getDate();
    r.setDate(1);
    r.setMonth(r.getMonth() + n);
    const last = new Date(r.getFullYear(), r.getMonth() + 1, 0).getDate();
    r.setDate(Math.min(day, last));
  } else if (repeat === 'yearly') {
    const day = d.getDate();
    r.setDate(1);
    r.setFullYear(r.getFullYear() + n);
    const last = new Date(r.getFullYear(), r.getMonth() + 1, 0).getDate();
    r.setDate(Math.min(day, last));
  }
  return r;
}

/** from 에 닿기 조금 전의 반복 순번. 오래된 반복 일정도 처음부터 하나씩 세지 않게 한다 */
function skipTo(s: Date, freq: CalEvent['repeat'], from: Date): number {
  const days = Math.floor((from.getTime() - s.getTime()) / 86400000);
  const n = freq === 'daily' ? days : freq === 'weekly' ? Math.floor(days / 7)
    : freq === 'monthly' ? (from.getFullYear() - s.getFullYear()) * 12 + from.getMonth() - s.getMonth() : from.getFullYear() - s.getFullYear();
  return Math.max(0, n - 2);
}

/** 원래 규칙(간격·종료일·횟수·요일)이 있는 반복 일정의 시작 시각들. to 이전까지. from 을 주면 그보다 한참 앞은 건너뛴다(횟수 제한이 있으면 처음부터 센다) */
export function* ruleStarts(ev: CalEvent, s: Date, to: Date, from?: Date): Generator<Date> {
  const r = parseRule(ev.recurrence)!;
  const at = (y: number, m: number, d: number) => new Date(y, m, d, s.getHours(), s.getMinutes(), s.getSeconds());
  let emitted = 0;
  const n0 = from && !r.count ? Math.floor(skipTo(s, r.freq, from) / r.interval) : 0;
  for (let n = n0; n < n0 + 5000; n++) {
    const k = n * r.interval;
    let list: Date[];
    if (r.freq === 'weekly' && r.byDay.length) {
      const monday = s.getDate() - ((s.getDay() + 6) % 7);
      list = r.byDay.map((b) => at(s.getFullYear(), s.getMonth(), monday + 7 * k + ((b.day + 6) % 7)));
    } else if (r.freq === 'monthly' && r.byDay.length) {
      const y = s.getFullYear(), m = s.getMonth() + k;
      const len = new Date(y, m + 1, 0).getDate();
      list = [];
      for (const b of r.byDay) {
        const days = Array.from({ length: len }, (_, i) => i + 1).filter((d) => new Date(y, m, d).getDay() === b.day);
        const pick = b.nth === 0 ? days : [b.nth > 0 ? days[b.nth - 1] : days[days.length + b.nth]];
        for (const d of pick) if (d) list.push(at(y, m, d));
      }
    } else {
      const d = shift(s, r.freq, k);
      list = r.freq === 'daily' && r.byDay.length && !r.byDay.some((b) => b.day === d.getDay()) ? [] : [d];
      if (d >= to) return;
    }
    list.sort((a, b) => a.getTime() - b.getTime());
    for (const d of list) {
      if (d < s) continue;
      if (d >= to || (r.until && d > r.until) || (r.count && emitted >= r.count)) return;
      emitted++;
      yield d;
    }
  }
}

/** 일정마다 날짜 문자열을 한 번만 해석한다 (일정은 바뀔 때 새 객체가 된다) */
const times = new WeakMap<CalEvent, { start: string; end: string; s: Date; e: Date }>();
function timesOf(ev: CalEvent) {
  let t = times.get(ev);
  if (!t || t.start !== ev.start || t.end !== ev.end) { t = { start: ev.start, end: ev.end, s: new Date(ev.start), e: new Date(ev.end) }; times.set(ev, t); }
  return t;
}

/** [from, to) 범위의 반복 일정을 개별 발생(occurrence)으로 펼침 */
export function expand(events: CalEvent[], from: Date, to: Date): Occurrence[] {
  const out: Occurrence[] = [];
  for (const ev of events) {
    const { s, e } = timesOf(ev);
    const dur = e.getTime() - s.getTime();
    if (ev.repeat === 'none') {
      if (s < to && e >= from) out.push({ event: ev, start: s, end: e });
      continue;
    }
    if (s >= to) continue;
    const near = new Date(from.getTime() - Math.max(0, dur)); // 이보다 앞에서 시작한 회차는 범위에 걸치지 않는다
    if (ev.lunar && ev.repeat === 'yearly') {
      // 음력 반복: 음력 연도마다 같은 음력 월/일의 양력 날짜를 계산
      const first = solarToLunar(s)?.year ?? s.getFullYear();
      for (let ly = Math.max(first, from.getFullYear() - 1); ly <= to.getFullYear() + 1; ly++) {
        const d = lunarToSolar(ly, ev.lunar);
        if (!d) continue;
        const os = new Date(d.getFullYear(), d.getMonth(), d.getDate(), s.getHours(), s.getMinutes());
        if (os < s || os >= to) continue;
        const oe = new Date(os.getTime() + dur);
        if (oe >= from) out.push({ event: ev, start: os, end: oe });
      }
      continue;
    }
    if (parseRule(ev.recurrence)?.freq === ev.repeat) {
      const skip = new Set((ev.skip ?? []).map((x) => new Date(x).getTime()));
      for (const os of ruleStarts(ev, s, to, near)) {
        const oe = new Date(os.getTime() + dur);
        if (oe >= from && !skip.has(os.getTime())) out.push({ event: ev, start: os, end: oe });
      }
      continue;
    }
    const n0 = skipTo(s, ev.repeat, near);
    for (let n = n0; n < n0 + 5000; n++) {
      const os = shift(s, ev.repeat, n);
      if (os >= to) break;
      const oe = new Date(os.getTime() + dur);
      if (oe >= from) out.push({ event: ev, start: os, end: oe });
    }
  }
  return out.sort((a, b) => a.start.getTime() - b.start.getTime());
}

/** 특정 날짜에 걸치는 일정 */
export function onDay(occ: Occurrence[], day: Date): Occurrence[] {
  const s = startOfDay(day);
  const e = addDays(s, 1);
  return occ.filter((o) => o.start < e && o.end >= s && (o.end > s || o.start >= s));
}

export const fmtTime = (d: Date) =>
  `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/** 음력 반복 일정의 앞으로 N년치 양력 시작일 (구글/ICS 내보내기용) */
export function lunarYearlyStarts(ev: CalEvent, years = 20): Date[] {
  if (!ev.lunar || ev.repeat !== 'yearly') return [];
  const s = new Date(ev.start);
  const first = solarToLunar(s)?.year ?? s.getFullYear();
  const out: Date[] = [];
  for (let ly = first; ly < first + years; ly++) {
    const d = lunarToSolar(ly, ev.lunar);
    if (!d) continue;
    const os = new Date(d.getFullYear(), d.getMonth(), d.getDate(), s.getHours(), s.getMinutes());
    if (os > s) out.push(os); // 첫 발생(=DTSTART)은 제외
  }
  return out;
}
