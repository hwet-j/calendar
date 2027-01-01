import { fromICS, toICS } from '../src/lib/ics';
import { changeKind, dateLabel, dueLabel, markedDays, memoRows, memosFromICS, memosOn, mergeMemos, newMemo, parseMemos, toEventParams, toggleDone, type Memo } from '../src/lib/memo';
import { applyPrefill } from '../src/lib/prefill';
import type { CalEvent } from '../src/lib/types';

const T = '2027-01-10';
const at = (d: string) => new Date(`${d}T12:00:00`);
const mk = (id: string, kind: Memo['kind'], text: string, date?: string, made = '2027-01-01') => newMemo(id, kind, text, at(made), date);
const ids = (l: ReturnType<typeof memoRows>) => l.map((r) => (r.type === 'memo' ? r.memo.id : r.type === 'done' ? `done${r.count}` : r.type === 'day' ? `[${r.title}]` : `#${r.title}`));

test('종류별 규칙: 기록은 오늘 날짜가 붙고, 목표에는 날짜가 없고, 할 일의 기한은 선택이다', () => {
  expect(mk('a', 'log', ' 보일러 고침 ')).toMatchObject({ text: '보일러 고침', date: '2027-01-01' });
  expect(mk('b', 'goal', '여행', '2027-02-01').date).toBeUndefined();
  expect(mk('c', 'todo', '전구').date).toBeUndefined();
  // 기록의 날짜는 기한이 아니므로 할 일로 바꾸면 사라진다. 완료한 할 일을 기록으로 바꾸면 완료 표시가 없어진다
  expect(changeKind(mk('a', 'log', 'x'), 'todo', T).date).toBeUndefined();
  const l = changeKind(toggleDone(mk('c', 'todo', '전구', '2027-01-03')), 'log', T);
  expect([l.done, l.date]).toEqual([undefined, '2027-01-03']);
  expect(changeKind(mk('b', 'goal', 'x'), 'log', T).date).toBe(T);
});

test('메모 탭: 목표 → 기한 빠른 할 일 → 최근 기록 → 완료 순서, 찾을 때는 완료한 것도 나온다', () => {
  const list = [
    mk('t1', 'todo', '기한 없음'), mk('t2', 'todo', '세금 신고', '2027-01-20'), mk('t3', 'todo', '지난 일', '2027-01-05'),
    mk('l1', 'log', '보일러 고침', '2027-01-09'), mk('l2', 'log', '친구 만남', T), mk('g', 'goal', '운동'), toggleDone(mk('d', 'todo', '보일러 기사 부르기'), at(T)),
  ];
  expect(ids(memoRows(list, 'all', '', false, T))).toEqual(['#목표·약속', 'g', '#할 일', 't3', 't2', 't1', '#기록', '[오늘]', 'l2', '[어제]', 'l1', 'done1']);
  expect(ids(memoRows(list, 'todo', '', true, T))).toEqual(['t3', 't2', 't1', 'done1', 'd']);
  expect(ids(memoRows(list, 'all', '보일러', false, T))).toEqual(['#기록', '[어제]', 'l1', 'done1', 'd']);
});

test('달력: 그날까지인 할 일과 그날의 기록, 점은 안 끝난 것만', () => {
  const list = [mk('l', 'log', 'x', T), toggleDone(mk('d', 'todo', 'x', T)), mk('t', 'todo', 'x', T), toggleDone(mk('e', 'todo', 'x', '2027-01-11')), mk('g', 'goal', 'x')];
  expect(memosOn(list, T).map((m) => m.id)).toEqual(['t', 'd', 'l']);
  expect([...markedDays(list)]).toEqual([T]);
});

test('날짜 표시: 오늘·내일·어제·지난 기한·다른 해', () => {
  expect([T, '2027-01-11', '2027-01-09', '2027-01-20', '2026-12-31'].map((d) => dateLabel(d, T))).toEqual(['오늘', '내일', '어제', '1월 20일 (수)', '2026년 12월 31일 (목)']);
  expect(dueLabel(mk('a', 'todo', 'x', '2027-01-09'), T)).toEqual({ text: '어제 · 지남', late: true });
  expect(dueLabel(toggleDone(mk('a', 'todo', 'x', '2027-01-09')), T)?.late).toBe(false);
  expect(dueLabel(mk('a', 'log', 'x', '2027-01-09'), T)).toBeNull();
});

test('백업에서 그대로 돌아오고, 이미 있는 메모는 건드리지 않으며, 일정 가져오기와 섞이지 않는다', () => {
  const list = [mk('a', 'todo', '쉼표, 세미콜론; 역\\n슬래시\n둘째 줄', '2027-01-20'), mk('b', 'log', '있었던 일', '2026-12-31'), toggleDone(mk('c', 'goal', '목표'), at(T)), mk('d', 'todo', 'END:VTODO\nBEGIN:VEVENT')];
  const ev: CalEvent = { id: 'e', profileId: 'me', title: '치과', start: at(T).toISOString(), end: at(T).toISOString(), allDay: false, repeat: 'none', attendees: [], updatedAt: at(T).toISOString() };
  const ics = toICS([ev], list);
  expect(memosFromICS(ics, T)).toEqual(list);
  expect(fromICS(ics, 'me', () => 'n').map((e) => e.title)).toEqual(['치과']);
  const r = mergeMemos([{ ...list[0], text: '고친 글' }], memosFromICS(ics, T));
  expect([r.added, r.dup, r.list[0].text]).toEqual([3, 1, '고친 글']);
  // 일정만 공유할 때는 메모가 들어가지 않는다
  expect(toICS([ev])).not.toMatch(/VTODO|VJOURNAL/);
  // 다른 앱의 할 일은 가져오지 않는다
  expect(memosFromICS('BEGIN:VTODO\r\nUID:x\r\nSUMMARY:y\r\nDESCRIPTION:z\r\nEND:VTODO', T)).toEqual([]);
});

test('일정으로 옮겨도 글이 잘리지 않는다', () => {
  const base = { id: 'n', profileId: 'me', title: '', start: at(T).toISOString(), end: at(T).toISOString(), allDay: false, repeat: 'none', attendees: [], updatedAt: '' } as CalEvent;
  const e = applyPrefill(base, toEventParams(mk('a', 'todo', '병원\n접수증 챙기기', '2027-01-20')));
  expect([e.title, e.notes, e.allDay, new Date(e.start).getDate()]).toEqual(['병원', '접수증 챙기기', true, 20]);
  const long = '가'.repeat(1500);
  expect(applyPrefill(base, toEventParams(mk('a', 'goal', long))).notes).toBe(long);
});

test('저장된 값이 깨졌으면 알 수 있게 던지고, 모양이 다른 것은 뺀다', () => {
  expect(() => parseMemos('{')).toThrow();
  expect(() => parseMemos('{}')).toThrow();
  const ok = mk('a', 'log', 'x');
  expect(parseMemos(JSON.stringify({ memos: [ok, { id: 1 }, { ...ok, id: 'b', date: undefined }] }))).toEqual([ok]);
});
