import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Text } from 'react-native';

import { folderName, KEEP, parseAuto, pickAutoFolder, stopAuto, type AutoState } from '../lib/autoBackup';
import { autoBackup, autoStore } from '../lib/autoBackupRun';
import { useMemos } from '../lib/memoStore';
import type { CalEvent } from '../lib/types';
import { useTheme } from './theme';
import { Row, Section } from './ui';

/** 설정 화면의 자동 백업 켜기·상태·끄기 */
export function AutoBackupSection({ events }: { events: CalEvent[] }) {
  const t = useTheme();
  const { memos, ready } = useMemos();
  const [s, setS] = useState<AutoState | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => autoStore.get().then((v) => setS(parseAuto(v))).catch(() => {}), []);
  useEffect(() => { void load(); }, [load]);
  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try { await fn(); } catch (e) { Alert.alert('실패했어요', e instanceof Error ? e.message : String(e)); } finally { await load(); setBusy(false); }
  };
  const saveNow = async () => {
    if (!ready) throw new Error('메모를 불러오지 못했어요. 앱을 완전히 닫았다가 다시 열어 주세요.');
    const r = await autoBackup(events, memos, true);
    if (r === 'saved') Alert.alert('폴더에 저장했어요', '앞으로 앱을 여는 날 하루 한 번 저장해요.');
    else if (r === 'empty') Alert.alert('아직 저장할 일정이나 메모가 없어요', '하나라도 생기면 자동으로 시작해요.');
    else if (r === 'failed') Alert.alert('폴더에 저장하지 못했어요', '다른 폴더를 골라 주세요.');
  };
  const pick = () => run(async () => { if (await pickAutoFolder(autoStore)) await saveNow(); });
  const val = { fontSize: 14, color: t.sub } as const;
  const arrow = <Ionicons name="chevron-forward" size={18} color={t.faint} />;
  return (
    <>
      <Section title="자동 백업">
        {s ? (
          <>
            <Row icon={s.err ? 'alert-circle-outline' : 'checkmark-circle-outline'} label={s.err ? '저장하지 못했어요' : folderName(s.uri)} danger={!!s.err}
              right={<Text style={val}>{s.at ? new Date(s.at).toLocaleDateString('ko-KR') : '저장 전'}</Text>} />
            <Row icon="save-outline" label="지금 저장" onPress={() => run(saveNow)} right={arrow} />
            <Row icon="folder-outline" label="폴더 바꾸기" onPress={pick} right={arrow} />
            <Row icon="close-outline" label="자동 백업 끄기" last onPress={() => run(async () => { await stopAuto(autoStore); })} />
          </>
        ) : <Row icon="folder-outline" label="폴더 고르고 켜기" last onPress={pick} right={arrow} />}
      </Section>
      <Text style={{ fontSize: 12, color: t.sub, lineHeight: 18, marginHorizontal: 6, marginTop: -8 }}>
        {`앱을 여는 날 하루 한 번 모든 일정과 메모를 .ics 파일로 저장하고 최근 ${KEEP}개만 남겨요. 되돌릴 때는 위의 ".ics 파일 가져오기"를 쓰세요. 이때 프로필 구분은 돌아오지 않고 지금 고른 프로필로 들어가요. 다운로드 폴더 자체는 안드로이드가 막으니 그 안이나 문서 안에 새 폴더를 만들어 고르세요.`}
      </Text>
    </>
  );
}
