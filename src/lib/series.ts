import { ruleStarts } from './dates';
import { parseRule } from './rrule';
import type { CalEvent } from './types';

const stamp = (d: Date, allDay: boolean) => allDay
  ? `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`
  : d.toISOString().replace(/[-:]|\.\d+/g, '');

/** 앱에서 일정을 고친 뒤에도 원래 규칙(간격·종료일·요일)과 뺀 회차를 지키되, 바뀐 내용과 맞지 않는 부분은 뺀다 */
export function adjustRule(prev: CalEvent | undefined, next: CalEvent): CalEvent {
  if (!next.recurrence) return next;
  const rule = parseRule(next.recurrence);
  if (!prev || next.lunar || !rule || rule.freq !== next.repeat) return { ...next, recurrence: undefined, skip: undefined };
  const a = new Date(prev.start), b = new Date(next.start);
  if (a.getTime() === b.getTime() && prev.allDay === next.allDay) return next;

  const dayMoved = a.toDateString() !== b.toDateString();
  const strip = (l: string) => (dayMoved ? l.replace(/;BY[A-Z]+=[^;]*/g, '') : l);
  const lines = next.recurrence.filter((l) => l.includes('FREQ=')).map(strip);
  if (!rule.until && !next.skip?.length) return { ...next, recurrence: lines, skip: undefined };

  // 회차를 순서대로 짝지어(첫 회차→첫 회차…) 종료일과 뺀 회차를 새 날짜·시각으로 옮긴다. 회차 수가 달라지지 않게 한다.
  // 여러 요일 반복의 날짜를 옮기면 요일 규칙이 빠져 짝이 맞지 않으므로 종료일만 형식을 맞춰 남긴다.
  const paired = !(dayMoved && rule.byDay.length > 1);
  const skipAt = new Set((next.skip ?? []).map((x) => new Date(x).getTime()));
  const lastSkip = Math.max(0, ...skipAt);
  const stop = new Date((rule.until ? rule.until.getTime() : lastSkip) + 1);
  const free: CalEvent = { ...next, recurrence: lines.map((l) => l.replace(/;?UNTIL=[^;]*/, '')) };
  const moved = ruleStarts(free, b, new Date(stop.getTime() + 800 * 86_400_000));
  const skip: string[] = [];
  let last: Date | undefined;
  if (paired) {
    for (const old of ruleStarts(prev, a, stop)) {
      const to = moved.next().value as Date | undefined;
      if (!to) break;
      last = to;
      if (skipAt.has(old.getTime())) skip.push(to.toISOString());
    }
  }
  const until = rule.until && (last ?? (next.allDay ? rule.until : new Date(rule.until.getFullYear(), rule.until.getMonth(), rule.until.getDate(), 23, 59, 59)));
  return {
    ...next, skip: skip.length ? skip : undefined,
    recurrence: until ? lines.map((l) => l.replace(/UNTIL=[^;]*/, `UNTIL=${stamp(until, next.allDay)}`)) : lines,
  };
}
