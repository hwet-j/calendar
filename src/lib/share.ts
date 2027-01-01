import * as DocumentPicker from 'expo-document-picker';
import * as FS from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { fromICS, toICS } from './ics';
import { dayKey } from './dates';
import { memosFromICS, type Memo } from './memo';
import { uid } from './store';
import type { CalEvent } from './types';

/** .ics 파일로 내보내 카카오톡/메일/AirDrop 등 공유 시트로 전달 (구글·애플 캘린더에서 바로 열림) */
export const shareEvents = (events: CalEvent[], filename = 'calendar.ics') => shareICS(toICS(events), filename, '일정 공유');

/** 모든 일정과 메모가 든 백업 파일 */
export const shareBackup = (events: CalEvent[], memos: Memo[]) => shareICS(toICS(events, memos), `calendar-backup-${dayKey(new Date())}.ics`, '백업 파일 보내기');

async function shareICS(text: string, filename: string, dialogTitle: string) {
  const uri = `${FS.cacheDirectory}${filename}`;
  await FS.writeAsStringAsync(uri, text);
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'text/calendar', UTI: 'public.calendar-event', dialogTitle });
  }
}

export async function pickAndImport(profileId: string): Promise<{ events: CalEvent[]; memos: Memo[] } | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: ['text/calendar', 'text/plain', '*/*'], copyToCacheDirectory: true });
  if (r.canceled || !r.assets?.[0]) return null;
  const text = await FS.readAsStringAsync(r.assets[0].uri);
  return { events: fromICS(text, profileId, uid), memos: memosFromICS(text, dayKey(new Date())) };
}
