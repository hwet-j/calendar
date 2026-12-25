import { Alert } from 'react-native';
import * as G from './google';
import { makeCopy, moveEvent } from './copy';
import { uid, useStore } from './store';
import type { CalEvent } from './types';

/**
 * 일정 복사·이동. 기기에 저장한 뒤, 구글이 연결돼 있으면 구글에도 올린다.
 * 구글 반영이 실패해도 기기에는 저장하고 pendingSync 로 표시 → 설정의 "지금 동기화"에서 다시 올림.
 */
export function useEventActions() {
  const { state, saveEvent, deleteEvent } = useStore();

  const persist = async (list: CalEvent[]): Promise<number> => {
    let failed = 0;
    const token = state.google.connected ? await G.freshAccessToken() : null;
    for (const e of list) {
      let out = e;
      if (state.google.connected) {
        out = { ...out, pendingSync: true };
        if (token) {
          try {
            const r = await G.pushEvent(token, out);
            out = { ...out, googleId: r.id, pendingSync: r.problems.length > 0 };
            if (r.problems.length) failed++;
          } catch { failed++; }
        } else failed++;
      } else if (out.googleId) out = { ...out, pendingSync: true }; // 연결이 끊긴 동안의 수정: 다시 연결하면 올린다
      saveEvent(out);
    }
    return failed;
  };

  const warn = (failed: number) => {
    if (failed > 0) Alert.alert('구글에 일부만 반영됐어요', `${failed}건은 기기에만 저장됐어요. 설정에서 "지금 동기화"를 누르면 다시 올려요.`);
  };

  return {
    /** 일정 한 건을 저장한다(알림창 없음). 구글 연결 시 구글에도 올리고, 못 올리면 pendingSync 로 남긴다. 구글에 반영됐는지 돌려준다 */
    add: async (e: CalEvent): Promise<{ googleSynced: boolean | null }> => {
      const failed = await persist([e]);
      return { googleSynced: state.google.connected ? failed === 0 : null };
    },
    /** 일정 한 건을 지운다(알림창 없음). 구글에 올라간 일정이면 구글에서도 지운다. 구글 삭제 실패 시 기기 일정은 그대로 두고 false */
    remove: async (e: CalEvent): Promise<{ ok: boolean; googleRemoved: boolean | null }> => {
      let googleRemoved: boolean | null = null;
      if (e.googleId && state.google.connected) {
        const token = await G.freshAccessToken();
        if (!token) return { ok: false, googleRemoved: false };
        try { await G.removeEvent(token, e.googleId); googleRemoved = true; } catch (err) {
          // 구글에 이미 없는 일정(404·410)은 지운 것으로 본다
          if (!/Google API (404|410)/.test(String(err))) return { ok: false, googleRemoved: false };
          googleRemoved = true;
        }
      }
      deleteEvent(e.id);
      return { ok: true, googleRemoved };
    },
    /** base 를 days[] 각각만큼 옮긴 사본을 만든다. 만든 개수를 돌려준다 */
    copyOn: async (base: CalEvent, days: number[]): Promise<number> => {
      const now = new Date();
      const copies = days.map((d) => makeCopy(base, d, uid(), now));
      warn(await persist(copies));
      return copies.length;
    },
    move: async (e: CalEvent, days: number): Promise<void> => {
      warn(await persist([moveEvent(e, days)]));
    },
  };
}
