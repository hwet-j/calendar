import type { CalEvent } from './types';

/**
 * 동기화가 끝났을 때 결과를 "지금" 일정에 합친다. 동기화는 몇 초 걸려서 그 사이 일정이 추가·수정·삭제됐을 수 있다.
 * @param latest 지금 일정  @param base 동기화를 시작할 때의 일정
 * @param pushed base 를 구글에 올린 뒤(같은 순서, googleId 가 채워짐)  @param merged 구글에서 받아 합친 결과
 */
export function reconcile(latest: CalEvent[], base: CalEvent[], pushed: CalEvent[], merged: CalEvent[]): CalEvent[] {
  if (latest === base) return merged;
  const byId = (l: CalEvent[]) => new Map(l.map((e) => [e.id, e]));
  const baseBy = byId(base), pushedBy = byId(pushed), mergedBy = byId(merged), latestIds = new Set(latest.map((e) => e.id));
  const out: CalEvent[] = [];
  for (const e of latest) {
    const b = baseBy.get(e.id);
    if (b === e) { // 그 사이 안 바뀐 일정: 동기화 결과를 쓴다 (없으면 구글에서 지워진 것)
      const m = mergedBy.get(e.id);
      if (m) out.push(m);
      continue;
    }
    // 그 사이 고친 일정: 고친 내용을 지키고, 방금 받은 구글 id 만 이어 준다
    const g = pushedBy.get(e.id)?.googleId;
    out.push(!e.googleId && g ? { ...e, googleId: g, pendingSync: true } : e);
  }
  const have = new Set(out.map((e) => e.googleId).filter(Boolean));
  for (const m of merged) {
    if (latestIds.has(m.id) || baseBy.has(m.id)) continue; // base 에만 있으면 그 사이 지운 일정이라 되살리지 않는다
    if (m.googleId && have.has(m.googleId)) continue; // 그 사이 앱에서 올린 일정
    out.push(m);
  }
  return out;
}
