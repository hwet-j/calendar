import * as Notifications from 'expo-notifications';
import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AppState, Appearance } from 'react-native';
import React, { useEffect, useRef } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useTheme } from '../components/theme';
import { useDeferred } from '../components/useDeferred';
import { autoBackup } from '../lib/autoBackupRun';
import { buildSnapshot } from '../lib/assistantQuery';
import { writeAssistantSnapshot } from '../lib/assistantShare';
import * as G from '../lib/google';
import { rescheduleAll } from '../lib/notifications';
import { syncOnce } from '../lib/sync';
import { MemoProvider, useMemos } from '../lib/memoStore';
import { StoreProvider, uid, useStore } from '../lib/store';
import { refreshWidgets } from '../widget/refresh';

function Sync() {
  const { state, ready, updateEvents, setGoogle } = useStore();
  const latest = useRef(state);
  latest.current = state;
  const { memos, ready: memoReady } = useMemos();
  const latestMemos = useRef(memos);
  latestMemos.current = memos;
  const syncing = useRef(false);

  // 구글이 연결돼 있으면 앱을 켤 때·다시 앞으로 올 때 조용히 동기화한다(비서가 구글에 넣은 일정이 버튼 없이 나타남).
  // 2분 안에 다시 하지 않고, 동기화하는 사이 바뀐 일정은 그대로 지킨다(reconcile).
  useEffect(() => {
    if (!ready) return;
    const run = async () => {
      const base = latest.current;
      if (syncing.current || !base.google.connected) return;
      if (base.google.lastSync && Date.now() - Date.parse(base.google.lastSync) < 120_000) return;
      syncing.current = true;
      try {
        const token = await G.freshAccessToken();
        if (!token) return;
        if (!(await syncOnce(token, base, updateEvents, uid))) return;
        setGoogle({ ...latest.current.google, connected: true, lastSync: new Date().toISOString() });
      } catch {
        /* 조용한 동기화는 실패해도 넘어간다 — 설정의 '지금 동기화'로 직접 할 수 있다 */
      } finally {
        syncing.current = false;
      }
    };
    run();
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') run(); });
    return () => sub.remove();
  }, [ready, updateEvents, setGoogle]);

  // 일정이 바뀌면 알림 재예약, 위젯에 보이는 것이 바뀌면 위젯 갱신. 화면이 먼저 반응하도록 조금 미뤄서 한다
  useDeferred(ready, () => { rescheduleAll(latest.current.events).catch(() => {}); }, [state.events], 400, 2000);
  // 알림은 45일·60개까지만 미리 예약되므로 앱을 다시 볼 때마다 이어서 채운다. 예약할 내용이 그대로면 rescheduleAll 이 건너뛴다
  useEffect(() => {
    if (!ready) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sub = AppState.addEventListener('change', (st) => {
      clearTimeout(timer);
      if (st === 'active') timer = setTimeout(() => { rescheduleAll(latest.current.events, new Date(), { ask: false }).catch(() => {}); }, 1500);
    });
    return () => { clearTimeout(timer); sub.remove(); };
  }, [ready]);
  useDeferred(ready, () => { refreshWidgets(latest.current); }, [state.events, state.profiles, state.activeProfileId, state.showLunar, state.theme], 250, 1000);

  // AI 비서가 앱을 열지 않고 읽을 수 있게, 일정이 바뀔 때(1초 모아서)와 앱이 앞으로 올 때 읽기 전용 스냅샷을 다시 쓴다
  useEffect(() => {
    if (!ready) return;
    const write = () => {
      try {
        writeAssistantSnapshot(JSON.stringify(buildSnapshot(state)));
      } catch {
        /* 스냅샷 실패가 앱 동작을 막으면 안 된다 */
      }
    };
    let timer = setTimeout(write, 1000);
    // 앞으로 올 때는 화면이 뜬 뒤에 쓴다
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') { clearTimeout(timer); timer = setTimeout(write, 1000); } });
    return () => { clearTimeout(timer); sub.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.events, state.profiles, ready]);

  // 자동 백업: 앱을 켤 때와 앞으로 올 때, 화면이 뜬 뒤 여유를 두고 살핀다 (하루 한 번, 켜 둔 경우에만)
  useEffect(() => {
    if (!ready || !memoReady) return; // 메모를 못 읽은 채로 메모 없는 백업을 만들지 않는다
    let timer: ReturnType<typeof setTimeout>;
    const soon = () => { clearTimeout(timer); timer = setTimeout(() => { autoBackup(latest.current.events, latestMemos.current).catch(() => {}); }, 4000); };
    soon();
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') soon(); });
    return () => { clearTimeout(timer); sub.remove(); };
  }, [ready, memoReady]);

  // 앱 테마를 고정하면 네이티브 구성요소(스위치·날짜 선택창·키보드)도 같은 테마로 맞춤. 시스템이면 해제
  const theme = state.theme;
  useEffect(() => {
    try {
      // 웹 등 일부 환경에는 없을 수 있어 방어적으로 호출
      if (typeof Appearance.setColorScheme === 'function') {
        Appearance.setColorScheme(theme === 'light' ? 'light' : theme === 'dark' || theme === 'black' ? 'dark' : 'unspecified');
      }
    } catch {
      /* 테마 색 자체는 팔레트로 적용되므로 무시 */
    }
  }, [theme]);

  // 알림을 탭하면 해당 일정으로 이동
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      const id = r.notification.request.content.data?.eventId;
      if (typeof id === 'string') router.push(`/event/${id}`);
    });
    return () => sub.remove();
  }, []);
  return null;
}

export default function Root() {
  return (
    <SafeAreaProvider>
      <StoreProvider>
        <MemoProvider>
          <Sync />
          <Shell />
        </MemoProvider>
      </StoreProvider>
    </SafeAreaProvider>
  );
}

/** 테마는 저장소(StoreProvider) 안에서 읽어야 하므로 화면 골격을 별도 컴포넌트로 분리 */
function Shell() {
  const t = useTheme();
  return (
    <>
      <StatusBar style={t.dark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: t.bg },
          headerTintColor: t.text,
          headerShadowVisible: false,
          headerTitleStyle: { fontWeight: '700' },
          contentStyle: { backgroundColor: t.bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="event/[id]" options={{ title: '일정', presentation: 'modal' }} />
        <Stack.Screen name="memo/[id]" options={{ title: '메모', presentation: 'modal' }} />
        <Stack.Screen name="assistant" options={{ headerShown: false, animation: 'none' }} />
        <Stack.Screen name="day/[date]" options={{ headerShown: false, animation: 'none' }} />
        <Stack.Screen name="copy/[id]" options={{ title: '일정 복사' }} />
        <Stack.Screen name="profiles" options={{ title: '프로필' }} />
        <Stack.Screen name="settings" options={{ title: '설정' }} />
      </Stack>
    </>
  );
}
