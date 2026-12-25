import type { CalEvent } from './types';

/** 구글·ICS 반복 규칙(RRULE) 중 앱이 이해하는 부분 */
export interface Rule { freq: 'daily' | 'weekly' | 'monthly' | 'yearly'; interval: number; count?: number; until?: Date; byDay: { nth: number; day: number }[] }

const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

export function parseRule(lines: string[] | undefined): Rule | null {
  const line = lines?.find((l) => /FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)/.test(l));
  if (!line) return null;
  const p = new Map(line.replace(/^RRULE:/, '').split(';').map((x) => x.split('=') as [string, string]));
  const u = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(p.get('UNTIL') ?? '');
  let until: Date | undefined;
  if (u) {
    const [y, mo, d, h, mi, s] = u.slice(1, 7).map(Number);
    // 날짜만 있으면 그날까지 포함한다
    until = u[4] === undefined ? new Date(y, mo - 1, d, 23, 59, 59) : u[7] ? new Date(Date.UTC(y, mo - 1, d, h, mi, s)) : new Date(y, mo - 1, d, h, mi, s);
  }
  const byDay = (p.get('BYDAY') ?? '').split(',').flatMap((x) => {
    const m = /^([+-]?\d+)?(SU|MO|TU|WE|TH|FR|SA)$/.exec(x);
    return m ? [{ nth: Number(m[1] ?? 0), day: DAYS.indexOf(m[2]) }] : [];
  });
  return {
    freq: p.get('FREQ')!.toLowerCase() as Rule['freq'], interval: Math.max(1, Number(p.get('INTERVAL')) || 1),
    count: Number(p.get('COUNT')) || undefined, until, byDay,
  };
}

/** 앱에서 일정을 고친 뒤에도 원래 규칙(간격·종료일·요일)을 지키되, 바뀐 내용과 맞지 않는 부분은 뺀다 */
export function adjustRule(prev: CalEvent | undefined, next: CalEvent): CalEvent {
  if (!next.recurrence) return next;
  const rule = parseRule(next.recurrence);
  if (!prev || next.lunar || !rule || rule.freq !== next.repeat) return { ...next, recurrence: undefined, skip: undefined };
  const a = new Date(prev.start), b = new Date(next.start);
  let rec = next.recurrence;
  let skip = next.skip;
  if (a.getTime() !== b.getTime() || prev.allDay !== next.allDay) {
    const dayMoved = a.toDateString() !== b.toDateString();
    skip = undefined; // 뺀 회차는 원래 시각 기준이라 더 맞지 않는다
    rec = rec.filter((l) => l.includes('FREQ=')).map((l) => {
      let s = dayMoved ? l.replace(/;BY[A-Z]+=[^;]*/g, '') : l;
      // 종료일 형식은 종일/시간 일정이 서로 달라야 한다
      const until = rule.until;
      if (until && prev.allDay !== next.allDay) {
        const ymd = `${until.getFullYear()}${String(until.getMonth() + 1).padStart(2, '0')}${String(until.getDate()).padStart(2, '0')}`;
        const utc = new Date(until.getFullYear(), until.getMonth(), until.getDate(), 23, 59, 59).toISOString().replace(/[-:]|\.\d+/g, '');
        s = s.replace(/UNTIL=[^;]*/, `UNTIL=${next.allDay ? ymd : utc}`);
      }
      return s;
    });
  }
  return { ...next, recurrence: rec, skip };
}
