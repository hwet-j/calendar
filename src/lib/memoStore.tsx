import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Alert } from 'react-native';

import { mergeMemos, parseMemos, type Memo } from './memo';

/** 일정과 다른 키에 둔다: 메모를 고칠 때마다 일정 전체를 다시 쓰지 않는다 */
export const MEMO_KEY = 'calendar-app/memos/v1';

type Ctx = {
  memos: Memo[];
  /** 저장된 메모를 제대로 읽었을 때만 true. 그 전에는 고치거나 백업하지 않는다 */
  ready: boolean;
  failed: boolean;
  saveMemo(m: Memo): void;
  /** 지금 저장된 메모(없으면 undefined)를 보고 새 값을 정한다. null 이면 바꾸지 않는다 */
  updateMemo(id: string, f: (cur: Memo | undefined) => Memo | null): void;
  deleteMemo(id: string): void;
  importMemos(list: Memo[]): void;
};

const C = createContext<Ctx>(null as never);
export const useMemos = () => useContext(C);

export function MemoProvider({ children }: { children: React.ReactNode }) {
  const [memos, setMemos] = useState<Memo[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  /** 마지막으로 저장소와 같다고 아는 목록 */
  const saved = useRef<Memo[]>(memos);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(MEMO_KEY);
        if (raw) {
          try {
            const list = parseMemos(raw);
            saved.current = list;
            setMemos(list);
          } catch {
            // 깨진 내용을 빈 상태로 덮어쓰기 전에 따로 보관한다
            await AsyncStorage.setItem(`${MEMO_KEY}/broken`, raw);
            Alert.alert('저장된 메모를 읽지 못했어요', '원본은 기기에 따로 보관했어요. 백업 파일이 있으면 설정에서 가져올 수 있어요.');
          }
        }
        setStatus('ready');
      } catch {
        setStatus('failed');
      }
    })();
  }, []);

  useEffect(() => {
    if (status !== 'ready' || memos === saved.current) return;
    saved.current = memos;
    AsyncStorage.setItem(MEMO_KEY, JSON.stringify({ v: 1, memos })).catch(() => Alert.alert('메모를 저장하지 못했어요', '저장 공간을 확인해 주세요.'));
  }, [memos, status]);

  const value = useMemo<Ctx>(() => ({
    memos, ready: status === 'ready', failed: status === 'failed',
    saveMemo: (m) => setMemos((l) => (l.some((x) => x.id === m.id) ? l.map((x) => (x.id === m.id ? m : x)) : [...l, m])),
    updateMemo: (id, f) => setMemos((l) => {
      const at = l.findIndex((x) => x.id === id), next = f(l[at]);
      return !next ? l : at < 0 ? [...l, next] : l.map((x, i) => (i === at ? next : x));
    }),
    deleteMemo: (id) => setMemos((l) => (l.some((x) => x.id === id) ? l.filter((x) => x.id !== id) : l)),
    importMemos: (list) => setMemos((l) => mergeMemos(l, list).list),
  }), [memos, status]);
  return <C.Provider value={value}>{children}</C.Provider>;
}
