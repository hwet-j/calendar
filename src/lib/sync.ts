import * as G from './google';
import { reconcile } from './reconcile';
import type { AppState, CalEvent } from './types';

export interface SyncResult { failed: number; problems: string[]; pulled: number }

let running = false; // 자동·수동 동기화가 겹치면 같은 일정이 구글에 두 번 올라간다

/** 로컬 변경을 올리고 구글 일정을 받아 합친다. 이미 동기화 중이면 null. 받기에 실패해도 올린 결과(구글 id)는 저장한다 */
export async function syncOnce(token: string, base: AppState, updateEvents: (f: (cur: CalEvent[]) => CalEvent[]) => void, newId: () => string): Promise<SyncResult | null> {
  if (running) return null;
  running = true;
  try {
    const local = [...base.events];
    const problems: string[] = [];
    let failed = 0;
    for (let i = 0; i < local.length; i++) {
      if (local[i].googleId && !local[i].pendingSync) continue;
      try {
        const r = await G.pushEvent(token, local[i]);
        local[i] = { ...local[i], googleId: r.id, pendingSync: r.problems.length > 0 };
        if (r.problems.length) { failed++; problems.push(`${local[i].title}: ${r.problems.join(', ')}`); }
      } catch { failed++; local[i] = { ...local[i], pendingSync: true }; }
    }
    const range = G.pullRange();
    let pulled: CalEvent[];
    try {
      pulled = await G.pullEvents(token, base.activeProfileId ?? base.profiles[0].id, newId, local, range);
    } catch (e) {
      updateEvents((cur) => reconcile(cur, base.events, local, local));
      throw e;
    }
    const merged = G.mergePulled(local, pulled, range);
    updateEvents((cur) => reconcile(cur, base.events, local, merged));
    return { failed, problems, pulled: pulled.length };
  } finally { running = false; }
}
