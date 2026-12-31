/* eslint-disable @typescript-eslint/no-explicit-any */
jest.mock('expo-notifications', () => {
  const scheduled: any[] = [];
  return {
    __scheduled: scheduled,
    setNotificationHandler: jest.fn(),
    setNotificationChannelAsync: jest.fn(async () => {}),
    AndroidImportance: { HIGH: 4 },
    getPermissionsAsync: jest.fn(async () => ({ granted: true })),
    requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
    cancelAllScheduledNotificationsAsync: jest.fn(async () => { scheduled.length = 0; }),
    scheduleNotificationAsync: jest.fn(async (req: any) => { await new Promise((r) => setTimeout(r, 5)); scheduled.push(req); return 'id'; }),
    SchedulableTriggerInputTypes: { DATE: 'date' },
  };
});

import * as N from 'expo-notifications';
import { rescheduleAll } from '../src/lib/notifications';
import type { CalEvent } from '../src/lib/types';

const scheduled = (N as any).__scheduled as any[];
const now = new Date(2026, 10, 25, 8, 0);
const ev = (id: string, title: string, o: Partial<CalEvent> = {}): CalEvent => ({
  id, profileId: 'a', title, start: new Date(2026, 10, 26, 12).toISOString(), end: new Date(2026, 10, 26, 13).toISOString(),
  allDay: false, repeat: 'none', attendees: [], updatedAt: now.toISOString(), reminderMinutes: 10, ...o,
});

beforeEach(() => { scheduled.length = 0; });

test('알림 없음으로 바꾼 일정은 예약되지 않음', async () => {
  await rescheduleAll([ev('1', '알림 있음'), ev('2', '알림 없음', { reminderMinutes: undefined })], now);
  expect(scheduled.map((s) => s.content.title)).toEqual(['알림 있음']);
});

test('연달아 호출돼도 마지막 상태만 남음 (지운 알림이 되살아나지 않음)', async () => {
  const before = [ev('1', '옛 알림 A'), ev('2', '옛 알림 B'), ev('3', '옛 알림 C')];
  const after = before.map((e) => ({ ...e, reminderMinutes: undefined })); // 사용자가 알림을 모두 없앰
  const p1 = rescheduleAll(before, now); // 이전 상태 예약이 진행되는 도중에
  const p2 = rescheduleAll(after, now);  // 새 상태가 들어옴
  await Promise.all([p1, p2]);
  expect(scheduled).toEqual([]);
});

test('종일 일정 알림은 해당 날 오전 9시 기준 (자정이 아님)', async () => {
  await rescheduleAll([ev('1', '종일', { allDay: true, start: new Date(2026, 10, 27).toISOString(), end: new Date(2026, 10, 27).toISOString(), reminderMinutes: 0 })], now);
  const at: Date = scheduled[0].trigger.date;
  expect([at.getMonth(), at.getDate(), at.getHours(), at.getMinutes()]).toEqual([10, 27, 9, 0]);
});

test('예약 범위 밖 알림이 있으면 그 하루 전에 앱을 열어 달라고 알린다', async () => {
  const far = new Date(2027, 2, 10, 12);
  await expect(rescheduleAll([ev('near', '가까운'), ev('far', '먼 일정', { start: far.toISOString(), end: far.toISOString() })], now)).resolves.toBe(1);
  expect(scheduled.map((s) => s.content.title)).toEqual(['가까운', '일정 알림을 이어서 예약해 주세요']);
  expect(scheduled[1].trigger.date).toEqual(new Date(2027, 2, 9, 11, 50));
});

test('예약할 내용이 그대로면 지우고 다시 예약하지 않는다', async () => {
  const cancel = N.cancelAllScheduledNotificationsAsync as jest.Mock;
  const events = [ev('same', '그대로')];
  await rescheduleAll(events, now);
  const before = cancel.mock.calls.length;
  await rescheduleAll([...events, ev('quiet', '알림 없는 일정', { reminderMinutes: undefined })], now);
  expect(cancel.mock.calls.length).toBe(before);
  expect(scheduled.map((s) => s.content.title)).toEqual(['그대로']);
  await rescheduleAll([ev('same', '바뀐 제목')], now);
  expect(scheduled.map((s) => s.content.title)).toEqual(['바뀐 제목']);
});

test('일정이 그대로여도 날이 지나 다시 부르면 범위에 들어온 알림이 이어서 예약된다', async () => {
  const far = new Date(2027, 2, 10, 12);
  const events = [ev('far2', '먼 일정', { start: far.toISOString(), end: far.toISOString() })];
  await rescheduleAll(events, now);
  expect(scheduled.map((s) => s.content.title)).toEqual(['일정 알림을 이어서 예약해 주세요']);
  await rescheduleAll(events, new Date(2027, 1, 1, 8));
  expect(scheduled.map((s) => s.content.title)).toEqual(['먼 일정']);
});

test('알림 권한: 앱으로 돌아올 때는 묻지 않고, 더 물을 수 없으면 요청하지 않는다', async () => {
  const get = N.getPermissionsAsync as jest.Mock, ask = N.requestPermissionsAsync as jest.Mock;
  const events = [ev('perm', '권한 시험')];
  ask.mockClear();
  ask.mockResolvedValue({ granted: false });
  get.mockResolvedValue({ granted: false, canAskAgain: true });
  await rescheduleAll(events, now); // 처음에는 한 번 묻는다
  expect(ask).toHaveBeenCalledTimes(1);
  for (let i = 0; i < 5; i++) await rescheduleAll(events, now, { ask: false });
  expect(ask).toHaveBeenCalledTimes(1);
  get.mockResolvedValue({ granted: false, canAskAgain: false });
  await rescheduleAll(events, now);
  expect(ask).toHaveBeenCalledTimes(1);
  expect(scheduled).toEqual([]);
  get.mockResolvedValue({ granted: true }); // 설정에서 켜고 돌아오면 묻지 않고 예약된다
  await rescheduleAll(events, now, { ask: false });
  expect(ask).toHaveBeenCalledTimes(1);
  expect(scheduled.map((x) => x.content.title)).toEqual(['권한 시험']);
});
