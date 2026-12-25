import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Alert } from 'react-native';
import type { AppState, CalEvent, Profile, ThemeChoice } from './types';
import { visibleEvents } from './filter';

export const STORAGE_KEY = 'calendar-app/state/v1';
const KEY = STORAGE_KEY;
export const PALETTE = ['#4F7CFF', '#FF6B6B', '#2EC4B6', '#FFB347', '#9B5DE5', '#43AA8B', '#F15BB5', '#8D99AE'];
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export const initialState = (): AppState => ({
  profiles: [{ id: 'me', name: '나', color: PALETTE[0], visible: true }],
  events: [],
  activeProfileId: null,
  google: { connected: false },
});

type Ctx = {
  state: AppState;
  ready: boolean;
  shown: CalEvent[];
  setActive(id: string | null): void;
  saveEvent(e: CalEvent): void;
  deleteEvent(id: string): void;
  importEvents(list: CalEvent[]): void;
  saveProfile(p: Profile): void;
  deleteProfile(id: string): void;
  setGoogle(g: AppState['google']): void;
  setShowLunar(v: boolean): void;
  setTheme(t: ThemeChoice): void;
  /** 지금 일정을 받아 새 목록을 만든다 (동기화 결과 반영) */
  updateEvents(f: (cur: CalEvent[]) => CalEvent[]): void;
};

const C = createContext<Ctx>(null as never);
export const useStore = () => useContext(C);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState>(initialState);
  const [ready, setReady] = useState(false);
  const loaded = useRef(false);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then(async (raw) => {
        if (raw) {
          try { setState({ ...initialState(), ...JSON.parse(raw) }); }
          catch {
            // 깨진 내용을 빈 상태로 덮어쓰기 전에 따로 보관한다
            await AsyncStorage.setItem(`${KEY}/broken`, raw);
            Alert.alert('저장된 일정을 읽지 못했어요', '원본은 기기에 따로 보관했어요. 구글에 연결돼 있었다면 설정에서 다시 동기화해 주세요.');
          }
        }
        loaded.current = true;
      })
      // 읽기 자체가 실패하면 loaded 를 켜지 않는다: 빈 상태로 덮어써서 일정을 잃지 않게
      .catch(() => Alert.alert('일정을 불러오지 못했어요', '지금 바꾼 내용은 저장되지 않아요. 앱을 완전히 닫았다가 다시 열어 주세요.'))
      .finally(() => setReady(true));
  }, []);

  useEffect(() => {
    if (loaded.current) AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
  }, [state]);

  const upd = useCallback((f: (s: AppState) => AppState) => setState(f), []);

  const value = useMemo<Ctx>(() => ({
    state, ready,
    shown: visibleEvents(state),
    setActive: (id) => upd((s) => ({ ...s, activeProfileId: id })),
    saveEvent: (e) => upd((s) => ({
      ...s,
      events: s.events.some((x) => x.id === e.id) ? s.events.map((x) => (x.id === e.id ? e : x)) : [...s.events, e],
    })),
    deleteEvent: (id) => upd((s) => ({ ...s, events: s.events.filter((e) => e.id !== id) })),
    importEvents: (list) => upd((s) => ({ ...s, events: [...s.events, ...list] })),
    updateEvents: (f) => upd((s) => ({ ...s, events: f(s.events) })),
    saveProfile: (p) => upd((s) => ({
      ...s,
      profiles: s.profiles.some((x) => x.id === p.id) ? s.profiles.map((x) => (x.id === p.id ? p : x)) : [...s.profiles, p],
    })),
    deleteProfile: (id) => upd((s) => {
      if (s.profiles.length <= 1) return s;
      const profiles = s.profiles.filter((p) => p.id !== id);
      return {
        ...s, profiles,
        events: s.events.filter((e) => e.profileId !== id),
        activeProfileId: s.activeProfileId === id ? null : s.activeProfileId,
      };
    }),
    setGoogle: (google) => upd((s) => ({ ...s, google })),
    setShowLunar: (showLunar) => upd((s) => ({ ...s, showLunar })),
    setTheme: (theme) => upd((s) => ({ ...s, theme })),
  }), [state, ready, upd]);

  return <C.Provider value={value}>{children}</C.Provider>;
}
