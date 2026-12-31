import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { expand, fmtTime } from './dates';
import type { CalEvent, Occurrence } from './types';

const HORIZON_DAYS = 45;
const MAX_SCHEDULED = 60; // iOS는 앱당 예약 64개 제한
const LOOKAHEAD_DAYS = 400; // 예약하지 못한 알림이 있는지 살펴보는 범위 (매년 반복 포함)
const DAY = 86400000;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false,
  }),
});

/** ask 가 false 면 확인만 하고 권한 창을 띄우지 않는다 */
export async function ensurePermission(ask = true): Promise<boolean> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('reminders', {
      name: '일정 알림', importance: Notifications.AndroidImportance.HIGH,
    });
  }
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted) return true;
  if (!ask || cur.canAskAgain === false) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

const ALLDAY_HOUR = 9; // 종일 일정 알림의 기준 시각 (자정에 울리지 않도록 오전 9시)

/** 알림 기준 시각: 시간 일정은 시작 시각, 종일 일정은 그 날 오전 9시 */
const baseTime = (o: Occurrence) =>
  o.event.allDay ? new Date(o.start.getFullYear(), o.start.getMonth(), o.start.getDate(), ALLDAY_HOUR) : o.start;

let latest = 0; // 가장 최근 요청 번호
let chain: Promise<unknown> = Promise.resolve();
let booked = ''; // 이번 실행에서 마지막으로 끝까지 예약한 내용. 같으면 지우고 다시 예약하지 않는다

/**
 * 모든 예약을 지우고 앞으로 올 알림을 다시 예약 (반복 일정은 개별 발생으로 펼침).
 * 호출이 겹쳐도 한 번에 하나씩만 실행하고, 더 새로운 요청이 들어오면 이전 요청은 중간에 멈춘다
 * (그렇지 않으면 이전 상태의 알림이 뒤늦게 예약돼 "지운 알림이 울리는" 문제가 생긴다).
 * 앱으로 돌아올 때는 ask: false 로 부른다 (권한 창이 닫혀도 '돌아옴'이라, 물으면 거부할 때마다 다시 묻게 된다).
 */
export function rescheduleAll(events: CalEvent[], now = new Date(), { ask = true } = {}): Promise<number> {
  const mine = ++latest;
  const run = chain.then(() => doReschedule(events, now, ask, () => mine !== latest));
  chain = run.catch(() => 0);
  return run;
}

async function doReschedule(events: CalEvent[], now: Date, ask: boolean, superseded: () => boolean): Promise<number> {
  if (superseded()) return 0;
  if (!(await ensurePermission(ask))) return 0;
  if (superseded()) return 0;
  const to = new Date(now.getTime() + LOOKAHEAD_DAYS * DAY);
  const all = expand(events.filter((e) => e.reminderMinutes !== undefined), now, to)
    .map((o) => ({ o, at: new Date(baseTime(o).getTime() - (o.event.reminderMinutes ?? 0) * 60000) }))
    .filter((x) => x.at > now)
    .sort((a, b) => a.at.getTime() - b.at.getTime());
  const horizon = now.getTime() + HORIZON_DAYS * DAY;
  const upcoming = all.filter((x) => x.at.getTime() <= horizon).slice(0, MAX_SCHEDULED);
  const missed = all[upcoming.length];
  const sig = JSON.stringify([upcoming.length, // 아직 못 한 알림이 범위에 들어오면 목록은 같아도 새로 예약해야 한다
    ...[...upcoming, ...(missed ? [missed] : [])].map(({ o, at }) => [o.event.id, o.event.title, o.event.location, o.event.allDay, o.start.getTime(), at.getTime()])]);
  if (sig === booked) return upcoming.length;
  booked = '';
  await Notifications.cancelAllScheduledNotificationsAsync();
  let n = 0;
  for (const { o, at } of upcoming) {
    if (superseded()) break; // 더 새로운 요청이 이어서 처리함
    await Notifications.scheduleNotificationAsync({
      content: {
        title: o.event.title,
        body: o.event.allDay ? '종일 일정' : `${fmtTime(o.start)}${o.event.location ? ' · ' + o.event.location : ''}`,
        data: { eventId: o.event.id },
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: 'reminders' },
    });
    n++;
  }
  // 예약은 앱을 열 때만 채워진다. 아직 예약하지 못한 알림이 있으면 그 하루 전에 앱을 열어 달라고 알린다
  if (missed && !superseded()) {
    const warnAt = new Date(missed.at.getTime() - DAY);
    if (warnAt > now) {
      await Notifications.scheduleNotificationAsync({
        content: { title: '일정 알림을 이어서 예약해 주세요', body: '캘린더를 한 번 열면 다음 일정 알림이 예약돼요.', data: {} },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: warnAt, channelId: 'reminders' },
      });
    }
  }
  if (!superseded()) booked = sig;
  return n;
}
