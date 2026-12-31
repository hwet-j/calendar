import { expand } from '../src/lib/dates';
import type { CalEvent } from '../src/lib/types';

const make = (start: Date, hours: number, repeat: CalEvent['repeat'], o: Partial<CalEvent> = {}): CalEvent => ({
  id: 'e', profileId: 'a', title: 't', start: start.toISOString(), end: new Date(start.getTime() + hours * 3600000).toISOString(),
  allDay: false, repeat, attendees: [], updatedAt: '', ...o,
});

test('오래된 반복 일정을 건너뛰어 펼쳐도 처음부터 센 결과와 같다', () => {
  const starts = [new Date(2019, 0, 31, 9), new Date(2020, 1, 29, 23, 30), new Date(2018, 11, 30, 0)];
  const rules: [CalEvent['repeat'], string | null][] = [
    ['daily', null], ['weekly', null], ['monthly', null], ['yearly', null],
    ['daily', 'FREQ=DAILY;INTERVAL=3'], ['weekly', 'FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE,FR'], ['weekly', 'FREQ=WEEKLY'],
    ['monthly', 'FREQ=MONTHLY;INTERVAL=5'], ['yearly', 'FREQ=YEARLY;INTERVAL=2'], ['daily', 'FREQ=DAILY;COUNT=2600'],
    ['weekly', 'FREQ=WEEKLY;UNTIL=20260215T000000Z'],
  ];
  let seen = 0;
  for (const s of starts) for (const [repeat, rule] of rules) for (const hours of [1, 30, 24 * 9]) {
    const ev = make(s, hours, repeat, rule ? { recurrence: [`RRULE:${rule}`] } : {});
    for (const [y, m] of [[2019, 1], [2024, 1], [2026, 0], [2026, 1], [2026, 6]]) {
      const from = new Date(y, m, 1), to = new Date(y, m + 1, 8);
      const want = expand([ev], s, to).filter((o) => o.end >= from).map((o) => o.start.getTime()); // 시작일부터 펼치면 건너뛰지 않는다
      expect(expand([ev], from, to).map((o) => o.start.getTime())).toEqual(want);
      seen += want.length;
    }
  }
  expect(seen).toBeGreaterThan(1000);
});
