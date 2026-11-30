import * as Notifications from 'expo-notifications';
import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AppState, Appearance } from 'react-native';
import React, { useEffect, useRef } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useTheme } from '../components/theme';
import { buildSnapshot } from '../lib/assistantQuery';
import { writeAssistantSnapshot } from '../lib/assistantShare';
import * as G from '../lib/google';
import { rescheduleAll } from '../lib/notifications';
import { StoreProvider, uid, useStore } from '../lib/store';
import { refreshWidgets } from '../widget/refresh';

function Sync() {
  const { state, ready, replaceEvents, setGoogle } = useStore();
  const latest = useRef(state);
  latest.current = state;
  const syncing = useRef(false);

  // 구글이 연결돼 있으면 앱을 켤 때·다시 앞으로 올 때 조용히 동기화한다(비서가 구글에 넣은 일정이 버튼 없이 나타남).
  // 2분 안에 다시 하지 않고, 동기화하는 사이 일정이 바뀌었으면 이번 결과는 버리고 다음에 한다.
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
        const local = [...base.events];
        for (let i = 0; i < local.length; i++) {
          if (local[i].googleId && !local[i].pendingSync) continue;
          try {
            const r = await G.pushEvent(token, local[i]);
            local[i] = { ...local[i], googleId: r.id, pendingSync: r.problems.length > 0 };
          } catch { local[i] = { ...local[i], pendingSync: true }; }
        }
        const range = G.pullRange();
        const pulled = await G.pullEvents(token, base.activeProfileId ?? base.profiles[0].id, uid, local, range);
        if (latest.current.events !== base.events) return;
        replaceEvents(G.mergePulled(local, pulled, range));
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
  }, [ready, replaceEvents, setGoogle]);

  // 일정/프로필이 바뀔 때마다 알림 재예약 + 홈 위젯 갱신
  useEffect(() => {
    if (!ready) return;
    rescheduleAll(state.events).catch(() => {});
    refreshWidgets(state);
  }, [state, ready]);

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
    const timer = setTimeout(write, 1000);
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') write(); });
    return () => { clearTimeout(timer); sub.remove(); };
  }, [state, ready]);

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
        <Sync />
        <Shell />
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
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="event/[id]" options={{ title: '일정', presentation: 'modal' }} />
        <Stack.Screen name="assistant" options={{ headerShown: false, animation: 'none' }} />
        <Stack.Screen name="copy/[id]" options={{ title: '일정 복사' }} />
        <Stack.Screen name="profiles" options={{ title: '프로필' }} />
        <Stack.Screen name="settings" options={{ title: '설정' }} />
      </Stack>
    </>
  );
}
