import AsyncStorage from '@react-native-async-storage/async-storage';

import { runAutoBackup, type AutoResult, type AutoStore } from './autoBackup';
import { toICS } from './ics';
import type { CalEvent } from './types';

/** 자동 백업 상태는 일정과 다른 키에 둔다 */
export const autoStore: AutoStore = {
  get: () => AsyncStorage.getItem('calendar.autoBackup'),
  set: (v) => AsyncStorage.setItem('calendar.autoBackup', v),
};

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** 모든 프로필의 일정을 .ics 로 저장한다. 되돌릴 때는 설정의 ".ics 파일 가져오기"를 쓴다 */
export function autoBackup(events: CalEvent[], force = false): Promise<AutoResult> {
  const today = ymd(new Date());
  return runAutoBackup(autoStore, async () => {
    if (!events.length) return null;
    const ics = toICS(events);
    return { sig: ics, text: () => ics };
  }, { name: `calendar-auto-${today}.ics`, mime: 'text/calendar' }, today, force);
}
