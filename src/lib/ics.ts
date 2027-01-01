import { lunarYearlyStarts } from './dates';
import { dateOnly, esc, parseDate, unesc, utc } from './icsText';
import { memoLines, type Memo } from './memo';
import { parseRule } from './rrule';
import type { CalEvent, Repeat } from './types';

const RRULE: Record<Repeat, string | null> = {
  none: null, daily: 'FREQ=DAILY', weekly: 'FREQ=WEEKLY', monthly: 'FREQ=MONTHLY', yearly: 'FREQ=YEARLY',
};

/** memos 는 백업 파일에만 넣는다 (일정 공유에는 넣지 않는다) */
export function toICS(events: CalEvent[], memos: Memo[] = []): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Calendar App//KO', 'CALSCALE:GREGORIAN'];
  for (const e of events) {
    const s = new Date(e.start), en = new Date(e.end);
    lines.push('BEGIN:VEVENT', `UID:${e.id}@calendar-app`, `DTSTAMP:${utc(new Date(e.updatedAt))}`);
    if (e.allDay) {
      lines.push(`DTSTART;VALUE=DATE:${dateOnly(s)}`, `DTEND;VALUE=DATE:${dateOnly(new Date(en.getTime() + 86400000))}`);
    } else lines.push(`DTSTART:${utc(s)}`, `DTEND:${utc(en)}`);
    lines.push(`SUMMARY:${esc(e.title)}`);
    if (e.color) lines.push(`X-COLOR:${e.color}`);
    if (e.location) lines.push(`LOCATION:${esc(e.location)}`);
    if (e.notes) lines.push(`DESCRIPTION:${esc(e.notes)}`);
    if (e.lunar && e.repeat === 'yearly') {
      // ICS에는 음력 반복이 없으므로 앞으로 20년치 날짜를 RDATE로 풀어 내보내고, 우리 앱용 X-LUNAR도 함께 기록
      const starts = lunarYearlyStarts(e);
      if (starts.length)
        lines.push(e.allDay ? `RDATE;VALUE=DATE:${starts.map(dateOnly).join(',')}` : `RDATE:${starts.map(utc).join(',')}`);
      lines.push(`X-LUNAR:${e.lunar.month},${e.lunar.day},${e.lunar.leap ? 1 : 0}`);
    } else {
      const own = parseRule(e.recurrence)?.freq === e.repeat ? e.recurrence! : null;
      const r = RRULE[e.repeat];
      if (own) lines.push(...own);
      else if (r) lines.push(`RRULE:${r}`);
      if (own && e.skip?.length) lines.push(e.allDay ? `EXDATE;VALUE=DATE:${e.skip.map((x) => dateOnly(new Date(x))).join(',')}` : `EXDATE:${e.skip.map((x) => utc(new Date(x))).join(',')}`);
    }
    if (e.reminderMinutes !== undefined)
      lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `TRIGGER:-PT${e.reminderMinutes}M`, `DESCRIPTION:${esc(e.title)}`, 'END:VALARM');
    lines.push('END:VEVENT');
  }
  lines.push(...memoLines(memos), 'END:VCALENDAR');
  return lines.join('\r\n');
}

export function fromICS(text: string, profileId: string, newId: () => string): CalEvent[] {
  const lines = text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
  const out: CalEvent[] = [];
  let cur: Record<string, string> | null = null;
  let alarm: number | undefined;
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') { cur = {}; alarm = undefined; continue; }
    if (line === 'END:VEVENT' && cur) {
      const st = cur.DTSTART && parseDate(cur.DTSTART);
      if (st && !isNaN(st.d.getTime())) {
        const en = cur.DTEND ? parseDate(cur.DTEND) : st;
        let end = isNaN(en.d.getTime()) ? st.d : en.d;
        if (st.allDay && cur.DTEND) end = new Date(end.getTime() - 86400000);
        const lm = /^(\d+),(\d+),([01])$/.exec(cur['X-LUNAR'] ?? '');
        const f = /FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)/.exec(cur.RRULE ?? '')?.[1];
        out.push({
          id: newId(), profileId, title: unesc(cur.SUMMARY ?? '(제목 없음)'),
          start: st.d.toISOString(), end: end.toISOString(), allDay: st.allDay,
          location: cur.LOCATION ? unesc(cur.LOCATION) : undefined,
          notes: cur.DESCRIPTION ? unesc(cur.DESCRIPTION) : undefined,
          repeat: (lm ? 'yearly' : f ? f.toLowerCase() : 'none') as Repeat, reminderMinutes: alarm,
          recurrence: !lm && f ? [`RRULE:${cur.RRULE}`] : undefined,
          skip: !lm && f && cur.EXDATE ? cur.EXDATE.split(',').map((x) => parseDate(x).d).filter((d) => !isNaN(d.getTime())).map((d) => d.toISOString()) : undefined,
          color: /^#[0-9a-f]{6}$/i.test(cur['X-COLOR'] ?? '') ? cur['X-COLOR'] : undefined,
          lunar: lm ? { month: +lm[1], day: +lm[2], leap: lm[3] === '1' } : undefined,
          attendees: [], updatedAt: new Date().toISOString(),
        });
      }
      cur = null; continue;
    }
    if (!cur) continue;
    const i = line.indexOf(':');
    if (i < 0) continue;
    const key = line.slice(0, i).split(';')[0];
    const val = line.slice(i + 1);
    if (key === 'TRIGGER') { const m = val.match(/^-PT(\d+)M$/); if (m) alarm = +m[1]; }
    else if (key === 'EXDATE' && cur.EXDATE) cur.EXDATE += `,${val}`;
    else if (!(key in cur)) cur[key] = val;
  }
  return out;
}
