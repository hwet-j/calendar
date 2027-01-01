import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import Constants from 'expo-constants';
import React, { useMemo, useState } from 'react';
import { Alert, Linking, Platform, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { R, Theme, useTheme } from '../components/theme';
import { Button, Row, Section } from '../components/ui';
import { AutoBackupSection } from '../components/AutoBackupSection';
import { ThemePicker } from '../components/ThemePicker';
import * as G from '../lib/google';
import { mergeMemos } from '../lib/memo';
import { useMemos } from '../lib/memoStore';
import { pickAndImport, shareBackup, shareEvents } from '../lib/share';
import { syncOnce } from '../lib/sync';
import { uid, useStore } from '../lib/store';
import { RELEASES_PAGE, fetchLatestApk, hasNewer, ownBuildNumber, type LatestApk } from '../lib/update';

WebBrowser.maybeCompleteAuthSession();

// .env 에 EXPO_PUBLIC_GOOGLE_CLIENT_ID_{ANDROID,IOS,WEB} 설정 (README 참고)
const CLIENT_ID = Platform.select({
  android: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID_ANDROID,
  ios: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID_IOS,
  default: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID_WEB,
});

export default function Settings() {
  const t = useTheme();
  const st = useMemo(() => styles(t), [t]);
  const insets = useSafeAreaInsets();
  const { state, shown, setGoogle, updateEvents, importEvents, setShowLunar, setTheme } = useStore();
  const { memos, ready: memoReady, importMemos } = useMemos();
  const [busy, setBusy] = useState(false);
  const [upd, setUpd] = useState<LatestApk | null>(null);
  const [updFail, setUpdFail] = useState(false);
  const discovery = AuthSession.useAutoDiscovery('https://accounts.google.com');
  // 설치형 클라이언트는 "com.googleusercontent.apps.<id>:/oauthredirect" 형태의 역방향 스킴 사용
  const redirectUri = CLIENT_ID && Platform.OS !== 'web'
    ? `com.googleusercontent.apps.${CLIENT_ID.split('.apps.googleusercontent.com')[0]}:/oauthredirect`
    : AuthSession.makeRedirectUri();
  const [request, , promptAsync] = AuthSession.useAuthRequest(
    { clientId: CLIENT_ID ?? '', scopes: G.GOOGLE_SCOPES, redirectUri, usePKCE: true, extraParams: { access_type: 'offline' } },
    discovery,
  );

  const connect = async () => {
    if (!CLIENT_ID) return Alert.alert('구글 클라이언트 ID가 필요해요', 'README의 "구글 연동 설정"을 따라 EXPO_PUBLIC_GOOGLE_CLIENT_ID_* 를 설정해 주세요.');
    try {
    const res = await promptAsync();
    if (res.type !== 'success' || !discovery || !request?.codeVerifier) return;
    const tok = await AuthSession.exchangeCodeAsync(
      { clientId: CLIENT_ID, code: res.params.code, redirectUri, extraParams: { code_verifier: request.codeVerifier } },
      discovery,
    );
    await G.saveToken({ accessToken: tok.accessToken, refreshToken: tok.refreshToken, expiresAt: Date.now() + (tok.expiresIn ?? 3600) * 1000 });
    const info = await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: `Bearer ${tok.accessToken}` } }).then((r) => r.json()).catch(() => ({}));
    setGoogle({ connected: true, email: info.email });
    } catch (e) { Alert.alert('구글에 연결하지 못했어요', e instanceof Error ? e.message : String(e)); }
  };

  const sync = async () => {
    setBusy(true);
    try {
      const t0 = await G.accessToken();
      if (t0 === 'offline') return Alert.alert('구글에 연결하지 못했어요', '인터넷 연결을 확인하고 다시 눌러 주세요.');
      if (t0 === 'expired') { setGoogle({ ...state.google, connected: false }); return Alert.alert('다시 로그인해 주세요'); }
      const r = await syncOnce(t0.token, state, updateEvents, uid);
      if (!r) return Alert.alert('이미 동기화하고 있어요', '잠시 뒤에 확인해 주세요.');
      const { failed, problems, pulled } = r;
      setGoogle({ ...state.google, connected: true, lastSync: new Date().toISOString() });
      Alert.alert(failed ? '일부만 동기화됐어요' : '동기화 완료', failed ? `구글에 완전히 반영하지 못한 일정이 ${failed}개 있어요. 기기에는 그대로 남아 있고 다음 동기화 때 다시 시도해요.${problems.length ? '\n\n' + problems.slice(0, 3).join('\n') : ''}` : `구글 일정 ${pulled}개를 반영했어요.`);
    } catch (e) { Alert.alert('동기화 실패', String(e)); } finally { setBusy(false); }
  };

  const disconnect = async () => { await G.saveToken(null); setGoogle({ connected: false }); };
  const doImport = async () => {
    try {
      const got = await pickAndImport(state.activeProfileId ?? state.profiles[0].id);
      if (!got) return;
      const all = got.events;
      // 같은 파일을 다시 가져와도 두 번 생기지 않게: 제목과 시작이 같으면 건너뛴다
      const key = (e: { title: string; start: string }) => `${e.title}|${e.start}`;
      const have = new Set(state.events.map(key));
      const list = all.filter((e) => !have.has(key(e)));
      if (list.length) importEvents(list);
      const m = mergeMemos(memos, got.memos);
      if (got.memos.length && !memoReady) Alert.alert('메모는 가져오지 못했어요', '앱을 완전히 닫았다가 다시 열고 한 번 더 해 주세요.');
      else if (m.added) importMemos(got.memos);
      const dup = all.length - list.length;
      const added = [list.length ? `일정 ${list.length}개` : '', memoReady && m.added ? `메모 ${m.added}개` : ''].filter(Boolean).join(', ');
      const skipped = [dup ? `일정 ${dup}개` : '', m.dup ? `메모 ${m.dup}개` : ''].filter(Boolean).join(', ');
      Alert.alert(added ? `${added}를 가져왔어요` : '새로 가져온 것이 없어요', skipped ? `이미 있는 ${skipped}는 건너뛰었어요.` : added ? undefined : '파일에서 일정을 찾지 못했어요. .ics 파일인지 확인해 주세요.');
    } catch (e) { Alert.alert('파일을 읽지 못했어요', e instanceof Error ? e.message : String(e)); }
  };

  const checkUpdate = async () => {
    setUpdFail(false);
    const l = await fetchLatestApk();
    if (!l) { setUpdFail(true); return Alert.alert('확인하지 못했어요', '인터넷 연결을 확인하고 다시 눌러 주세요.'); }
    setUpd(l);
    if (!hasNewer(ownBuildNumber(), l)) return Alert.alert('최신 버전이에요', `최신 빌드 #${l.n}`);
    Alert.alert('새 버전이 있어요', `빌드 #${l.n} 을 받을 수 있어요.`, [
      { text: '나중에', style: 'cancel' },
      { text: 'APK 받기', onPress: () => { Linking.openURL(l.apkUrl ?? l.page ?? RELEASES_PAGE).catch(() => {}); } },
    ]);
  };

  const connected = state.google.connected;
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 18, paddingBottom: insets.bottom + 24 }}>
      <View style={st.hero}>
        <View style={st.gIcon}><Ionicons name="logo-google" size={22} color={t.primary} /></View>
        <View style={{ flex: 1 }}>
          <Text style={st.heroT}>구글 캘린더</Text>
          <Text style={st.heroS}>
            {connected ? `연결됨${state.google.email ? ` · ${state.google.email}` : ''}` : '연결하면 구글 일정과 양방향으로 동기화돼요'}
          </Text>
          {state.google.lastSync && <Text style={st.heroS}>마지막 동기화 {new Date(state.google.lastSync).toLocaleString('ko-KR')}</Text>}
        </View>
      </View>
      {connected ? (
        <View style={{ gap: 8 }}>
          <Button text={busy ? '동기화 중…' : '지금 동기화'} icon="sync-outline" onPress={sync} disabled={busy} />
          <Button text="연결 해제" kind="danger" onPress={disconnect} />
        </View>
      ) : <Button text="구글 계정으로 연결" icon="logo-google" onPress={connect} disabled={!request} />}

      <Section title="화면 테마">
        <ThemePicker value={state.theme ?? 'system'} onChange={setTheme} />
      </Section>
      <Text style={st.note}>앱과 홈 위젯에 함께 적용돼요. 블랙은 완전한 검정 배경이라 OLED 화면에서 눈이 편하고 배터리도 아껴요.</Text>

      <Section title="표시">
        <Row icon="moon-outline" label="달력에 음력 표시" last
          right={<Switch value={!!state.showLunar} onValueChange={setShowLunar} trackColor={{ true: t.primary }} />} />
      </Section>

      <Section title="공유 · 가져오기">
        <Row icon="share-outline" label={`현재 보기 내보내기 (${shown.length}개)`} onPress={() => shareEvents(shown).catch((e) => Alert.alert('내보내지 못했어요', String(e)))} right={<Ionicons name="chevron-forward" size={18} color={t.faint} />} />
        <Row icon="download-outline" label=".ics 파일 가져오기" onPress={doImport} right={<Ionicons name="chevron-forward" size={18} color={t.faint} />} />
        <Row icon="archive-outline" label="백업 파일 보내기 (일정·메모 전체)" last onPress={() => { if (memoReady) shareBackup(state.events, memos).catch((e) => Alert.alert('내보내지 못했어요', String(e))); else Alert.alert('메모를 불러오지 못했어요', '앱을 완전히 닫았다가 다시 열어 주세요.'); }} right={<Ionicons name="chevron-forward" size={18} color={t.faint} />} />
      </Section>
      <Text style={st.note}>일정 상세에서 친구 이메일을 추가하면, 구글 연결 시 구글 캘린더가 초대를 보내 공유돼요. 내보낸 .ics 파일은 메신저·메일로 보내면 받는 사람이 자기 캘린더로 열 수 있어요. 메모는 백업 파일에만 들어가니, 백업 파일은 다른 사람에게 보내지 마세요.</Text>

      <AutoBackupSection events={state.events} />

      <Section title="알림 · 위젯">
        <Row icon="notifications-outline" label="일정 알림" right={<Text style={st.val}>일정별 설정</Text>} />
        <Row icon="apps-outline" label="홈 위젯" last right={<Text style={st.val}>{Platform.OS === 'android' ? '길게 눌러 추가' : 'iOS 준비 중'}</Text>} />
      </Section>
      <Text style={st.note}>안드로이드: 홈 화면을 길게 누르고 위젯에서 "오늘의 일정"을 추가하세요. 홈에서 선택한 프로필(또는 전체)이 그대로 표시돼요.</Text>

      <Section title="📲 앱 업데이트">
        <Row icon="information-circle-outline" label="설치된 빌드" right={<Text style={st.val}>{ownBuildNumber() > 0 ? `#${ownBuildNumber()}` : '확인 불가'}</Text>} />
        <Row icon="refresh-outline" label="새 버전 확인"
          onPress={checkUpdate}
          right={<Text style={st.val}>{updFail ? '확인 실패' : upd ? (hasNewer(ownBuildNumber(), upd) ? `새 버전 #${upd.n}` : `최신 #${upd.n}`) : '눌러서 확인'}</Text>} />
        <Row icon="download-outline" label="⬇️ 최신 APK 받기" last
          onPress={() => Linking.openURL(upd?.apkUrl ?? upd?.page ?? RELEASES_PAGE).catch(() => Alert.alert('열 수 없어요', '브라우저에서 GitHub 릴리스 페이지를 열어 주세요.'))}
          right={<Ionicons name="chevron-forward" size={18} color={t.faint} />} />
      </Section>
      <Text style={st.note}>받은 APK 를 열어 설치하면 데이터는 그대로 유지돼요. 처음엔 설정에서 브라우저의 출처를 알 수 없는 앱 설치를 허용해야 해요.</Text>

      <Text style={[st.note, { textAlign: 'center' }]}>v{Constants.expoConfig?.version}</Text>
    </ScrollView>
  );
}

const styles = (t: Theme) => StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: t.card, borderRadius: R.md, padding: 16, boxShadow: t.shadow },
  gIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: t.primarySoft, alignItems: 'center', justifyContent: 'center' },
  heroT: { fontSize: 17, fontWeight: '800', color: t.text },
  heroS: { fontSize: 13, color: t.sub, marginTop: 2 },
  note: { fontSize: 12, color: t.sub, lineHeight: 18, marginHorizontal: 6, marginTop: -8 },
  val: { fontSize: 14, color: t.sub },
});
