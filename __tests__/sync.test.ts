import { expand } from '../src/lib/dates';
import * as G from '../src/lib/google';
import { fromICS, toICS } from '../src/lib/ics';
import { reconcile } from '../src/lib/reconcile';
import { adjustRule } from '../src/lib/series';
import { syncOnce } from '../src/lib/sync';
import type { AppState, CalEvent } from '../src/lib/types';

const iso = (...a: [number, number, number, number?]) => new Date(a[0], a[1], a[2], a[3] ?? 0).toISOString();
const ev = (o: Partial<CalEvent>): CalEvent => ({
  id: 'e', profileId: 'a', title: 't', start: iso(2026, 0, 5, 9), end: iso(2026, 0, 5, 10), allDay: false, repeat: 'none', attendees: [], updatedAt: iso(2026, 0, 1), ...o,
});
const days = (e: CalEvent, to = new Date(2026, 2, 1)) => expand([e], new Date(2026, 0, 1), to).map((o) => `${o.start.getMonth() + 1}/${o.start.getDate()}`);
const rec = (r: string) => ev({ repeat: /FREQ=(\w+)/.exec(r)![1].toLowerCase() as CalEvent['repeat'], recurrence: [`RRULE:${r}`] });

describe('동기화하는 사이 바뀐 일정 (reconcile)', () => {
  const a = ev({ id: 'a' }), b = ev({ id: 'b', googleId: 'gb' });
  const base = [a, b];
  const pushed = [{ ...a, googleId: 'ga', pendingSync: false }, b];
  const merged = [...pushed, ev({ id: 'new', googleId: 'gn' })];
  test('그 사이 다른 일정을 추가해도 받은 구글 id 를 잃지 않는다 (잃으면 다음에 또 올라가 중복)', () => {
    const out = reconcile([a, b, ev({ id: 'c' })], base, pushed, merged);
    expect(out.map((e) => [e.id, e.googleId])).toEqual([['a', 'ga'], ['b', 'gb'], ['c', undefined], ['new', 'gn']]);
  });
  test('그 사이 고친 내용은 지키고 id 를 이어 붙여 다시 올릴 표시를 한다', () => {
    expect(reconcile([{ ...a, title: '고침' }, b], base, pushed, merged)[0]).toMatchObject({ title: '고침', googleId: 'ga', pendingSync: true });
  });
  test('그 사이 지운 일정은 되살아나지 않고, 앱에서 올린 일정은 두 벌이 되지 않는다', () => {
    const own = ev({ id: 'c', googleId: 'gn' });
    expect(reconcile([a, own], base, pushed, merged).map((e) => e.id)).toEqual(['a', 'c']);
  });
  test('구글에서 지워진 일정은 안 바뀐 경우에만 지운다', () => {
    expect(reconcile([...base], base, pushed, [pushed[0]]).map((e) => e.id)).toEqual(['a']);
    expect(reconcile([a, { ...b, title: 'x' }], base, pushed, [pushed[0]]).map((e) => e.id)).toEqual(['a', 'b']);
  });
});

test('받기에 실패해도 올린 일정의 구글 id 는 저장한다', async () => {
  let cur = [ev({ id: 'a' })];
  global.fetch = jest.fn(async (_u: unknown, init?: RequestInit) => init?.method === 'POST'
    ? { ok: true, status: 200, json: async () => ({ ...JSON.parse(String(init.body)), id: 'ga' }) }
    : { ok: false, status: 503, text: async () => 'x' }) as never;
  const st = { events: cur, profiles: [{ id: 'p' }], activeProfileId: null } as unknown as AppState;
  await expect(syncOnce('t', st, (f) => { cur = f(cur); }, () => 'n')).rejects.toThrow('503');
  expect(cur[0].googleId).toBe('ga');
});

describe('구글 반복 규칙', () => {
  test('종료일·횟수·간격·요일을 지킨다', () => {
    expect(days(rec('FREQ=WEEKLY;UNTIL=20260119T145959Z'))).toEqual(['1/5', '1/12', '1/19']);
    expect(days(rec('FREQ=DAILY;COUNT=3'))).toEqual(['1/5', '1/6', '1/7']);
    expect(days(rec('FREQ=WEEKLY;INTERVAL=2;COUNT=3'))).toEqual(['1/5', '1/19', '2/2']);
    expect(days(rec('FREQ=WEEKLY;COUNT=5;BYDAY=MO,WE,FR'))).toEqual(['1/5', '1/7', '1/9', '1/12', '1/14']);
    expect(days(rec('FREQ=MONTHLY;BYDAY=2TU'), new Date(2026, 3, 1))).toEqual(['1/13', '2/10', '3/10']);
    expect(days(rec('FREQ=MONTHLY;BYDAY=-1FR'))).toEqual(['1/30', '2/27']);
  });
  test('규칙이 없는 앱 일정은 예전처럼 계속 반복', () => expect(days(ev({ repeat: 'weekly' })).length).toBe(8));
  test('앱에서 제목만 고쳐도 원래 규칙이 구글에 그대로 간다', () => {
    const g = G.fromGoogle({ id: 'g', summary: 't', start: { dateTime: iso(2026, 0, 5, 9) }, end: { dateTime: iso(2026, 0, 5, 10) }, recurrence: ['RRULE:FREQ=WEEKLY;INTERVAL=2;UNTIL=20260301T000000Z'] }, 'a', 'x')!;
    expect(G.toGoogle(adjustRule(g, { ...g, title: '새 제목' })).recurrence).toEqual(['RRULE:FREQ=WEEKLY;INTERVAL=2;UNTIL=20260301T000000Z']);
    expect(G.toGoogle(adjustRule(g, { ...g, repeat: 'daily' })).recurrence).toEqual(['RRULE:FREQ=DAILY']);
  });
  test('요일을 옮기면 맞지 않는 요일 조건은 빼고 종료일은 마지막 회차에 맞춘다', () => {
    const p = rec('FREQ=WEEKLY;BYDAY=MO;UNTIL=20260301T000000Z');
    const r = adjustRule(p, { ...p, start: iso(2026, 0, 6, 9) });
    // 마지막 회차가 2/23(월)이었으니 새 마지막 회차는 2/24(화): 회차 수가 그대로다
    expect(r.recurrence).toEqual([`RRULE:FREQ=WEEKLY;UNTIL=${new Date(2026, 1, 24, 9).toISOString().replace(/[-:]|\.\d+/g, '')}`]);
  });
  test('시간이 있는 반복 일정에는 timeZone 을 보낸다 (구글 필수 항목)', () => {
    expect(G.toGoogle(ev({ repeat: 'weekly' })).start).toHaveProperty('timeZone');
    expect(G.toGoogle(ev({})).start).not.toHaveProperty('timeZone');
  });
  test('한 회차만 지우거나 옮긴 것은 원래 자리에서 빠진다', async () => {
    const items = [
      { id: 'm', summary: '회의', start: { dateTime: iso(2026, 0, 5, 9) }, end: { dateTime: iso(2026, 0, 5, 10) }, recurrence: ['RRULE:FREQ=WEEKLY;COUNT=3'] },
      { id: 'm_1', status: 'cancelled', recurringEventId: 'm', originalStartTime: { dateTime: iso(2026, 0, 12, 9) } },
      { id: 'm_2', summary: '회의', recurringEventId: 'm', originalStartTime: { dateTime: iso(2026, 0, 19, 9) }, start: { dateTime: iso(2026, 0, 20, 9) }, end: { dateTime: iso(2026, 0, 20, 10) } },
    ];
    global.fetch = jest.fn(async () => ({ ok: true, status: 200, json: async () => ({ items }) })) as never;
    let n = 0;
    const out = await G.pullEvents('t', 'a', () => `n${n++}`, []);
    expect(expand(out, new Date(2026, 0, 1), new Date(2026, 2, 1)).map((o) => o.start.getDate())).toEqual([5, 20]);
  });
});

test('.ics 내보내기 → 가져오기: 세미콜론·역슬래시·줄바꿈, 반복 규칙이 그대로', () => {
  const e = { ...rec('FREQ=WEEKLY;COUNT=3'), title: 'a;b,c', notes: 'C:\\new\n둘째', skip: [iso(2026, 0, 12, 9)] };
  expect(toICS([e])).toContain('SUMMARY:a\\;b\\,c');
  const [r] = fromICS(toICS([e]), 'a', () => 'x');
  expect(r).toMatchObject({ title: e.title, notes: e.notes });
  expect(days(r)).toEqual(['1/5', '1/19']);
});
