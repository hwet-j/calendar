import { expand, startOfDay } from './dates';
import { parseRule } from './rrule';
import { adjustRule } from './series';
import type { AppState, CalEvent } from './types';

/**
 * AI 비서 앱(com.hwetj.assistant) 연동: calendarapp://assistant?cmd=<URL인코딩 JSON>
 *   {v:1, id, ts(ms), op:'query', what:'events', from?:'YYYY-MM-DD', to?:'YYYY-MM-DD'}  → 일정 목록을 비서에게 돌려줌
 *   {v:1, id, ts(ms), op:'show', date:'YYYY-MM-DD'}                                    → 그 날짜 화면 열기
 *   {…, op:'update', eventId, series?:'YYYY-MM-DD', title?, start?, …}                    → 일정 수정. series 는 반복 일정 전체를 고칠 때 기준 회차의 날짜
 * 조회는 데이터를 바꾸지 않는다. 응답에는 제목·시간·장소·프로필만 담고, 메모·참석자 이메일은 담지 않는다.
 * 응답은 항상 비서 패키지로만 보낸다 (요청이 응답 대상을 정할 수 없음).
 */
export const ASSISTANT_PACKAGE = 'com.hwetj.assistant';
export const TTL_MS = 10 * 60 * 1000;
const MAX_ITEMS = 150;
const MAX_SPAN_DAYS = 92;

export type AssistantCmd =
  | { op: 'query'; id: string; what: 'events'; from: Date; to: Date }
  | { op: 'show'; id: string; date: Date }
  | { op: 'update'; id: string; eventId: string; /** 반복 일정 전체를 고칠 때 기준이 되는 회차의 날짜 */ series?: Date; patch: { title?: string; start?: Date; end?: Date; allDay?: boolean; location?: string; notes?: string; clearLocation?: boolean; clearNotes?: boolean } }
  | { op: 'delete'; id: string; eventId: string }
  | { op: 'add'; id: string; title: string; start: Date; end: Date; allDay: boolean; location?: string; notes?: string };

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const ymdhm = (d: Date) => `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

function parseYmd(v: unknown): Date | null {
  if (typeof v !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return null;
  const [y, mo, d] = [+m[1], +m[2], +m[3]];
  if (y < 2000 || y > 2100) return null;
  const dt = new Date(y, mo - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d ? dt : null;
}

/** 'YYYY-MM-DD' 또는 'YYYY-MM-DDTHH:mm(:ss)' (현지 시각). 그 밖의 형식은 null */
function parseWhen(v: unknown): { d: Date; dateOnly: boolean } | null {
  if (typeof v !== 'string') return null;
  const day = parseYmd(v);
  if (day) return { d: day, dateOnly: true };
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::\d{2})?$/.exec(v);
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  const ok = +m[1] >= 2000 && +m[1] <= 2100 && +m[4] < 24 && +m[5] < 60 && d.getMonth() === +m[2] - 1 && d.getDate() === +m[3];
  return ok ? { d, dateOnly: false } : null;
}

const clip = (v: unknown, max: number): string | undefined => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);

/** 바깥에서 온 JSON 문자열을 검증. 문제가 있으면 사람이 읽을 오류 문자열 */
export function parseCmd(raw: unknown, now: number = Date.now()): AssistantCmd | string {
  if (typeof raw !== 'string' || raw.length > 4000) return '요청 형식이 올바르지 않아요';
  let j: any;
  try { j = JSON.parse(raw); } catch { return '요청을 해석할 수 없어요'; }
  if (!j || typeof j !== 'object' || j.v !== 1) return '지원하지 않는 요청 버전이에요';
  if (typeof j.id !== 'string' || !/^[\w-]{1,64}$/.test(j.id)) return '요청 id 가 올바르지 않아요';
  if (typeof j.ts !== 'number' || Math.abs(now - j.ts) > TTL_MS) return '오래된 요청이에요';
  if (j.op === 'show') {
    const date = parseYmd(j.date);
    return date ? { op: 'show', id: j.id, date } : 'date(YYYY-MM-DD) 가 필요해요';
  }
  if (j.op === 'query' && j.what === 'events') {
    const today = startOfDay(new Date(now));
    const from = j.from === undefined ? today : parseYmd(j.from);
    const to = j.to === undefined ? (from ? new Date(from.getFullYear(), from.getMonth(), from.getDate() + 14) : null) : parseYmd(j.to);
    if (!from || !to) return 'from/to 는 YYYY-MM-DD 형식이어야 해요';
    if (to < from) return 'to 가 from 보다 앞서요';
    const span = Math.round((to.getTime() - from.getTime()) / 86400000);
    if (span > MAX_SPAN_DAYS) return `한 번에 ${MAX_SPAN_DAYS}일까지만 조회할 수 있어요`;
    return { op: 'query', id: j.id, what: 'events', from, to };
  }
  if (j.op === 'add') {
    const title = clip(j.title, 200);
    if (!title) return 'title 이 필요해요';
    const st = parseWhen(j.start);
    if (!st) return 'start 는 YYYY-MM-DD 또는 YYYY-MM-DDTHH:mm 형식이어야 해요';
    const allDay = j.allDay === true || (j.allDay == null && st.dateOnly);
    const en = j.end == null ? null : parseWhen(j.end);
    if (j.end != null && !en) return 'end 는 YYYY-MM-DD 또는 YYYY-MM-DDTHH:mm 형식이어야 해요';
    const start = allDay ? startOfDay(st.d) : st.d;
    const end = allDay ? startOfDay(en?.d ?? st.d) : (en?.d ?? new Date(st.d.getTime() + 3_600_000));
    if (end < start) return 'end 가 start 보다 앞서요';
    return { op: 'add', id: j.id, title, start, end, allDay, location: clip(j.location, 200), notes: clip(j.notes, 2000) };
  }
  if (j.op === 'delete' || j.op === 'update') {
    if (typeof j.eventId !== 'string' || !/^[\w-]{1,64}$/.test(j.eventId)) return 'eventId 가 올바르지 않아요 (일정 조회 결과의 id)';
    if (j.op === 'delete') return { op: 'delete', id: j.id, eventId: j.eventId };
    const patch: Extract<AssistantCmd, { op: 'update' }>['patch'] = {};
    if (j.title !== undefined) { const t = clip(j.title, 200); if (!t) return 'title 은 비울 수 없어요'; patch.title = t; }
    if (j.allDay !== undefined) { if (typeof j.allDay !== 'boolean') return 'allDay 는 true/false'; patch.allDay = j.allDay; }
    if (j.start !== undefined) { const w = parseWhen(j.start); if (!w) return 'start 는 YYYY-MM-DD 또는 YYYY-MM-DDTHH:mm 형식이어야 해요'; patch.start = w.d; }
    if (j.end !== undefined) { const w = parseWhen(j.end); if (!w) return 'end 는 YYYY-MM-DD 또는 YYYY-MM-DDTHH:mm 형식이어야 해요'; patch.end = w.d; }
    if (patch.start && patch.end && patch.end < patch.start) return 'end 가 start 보다 앞서요';
    if (j.location !== undefined) { if (j.location === '' || j.location === null) patch.clearLocation = true; else { const l = clip(j.location, 200); if (!l) return 'location 형식 오류'; patch.location = l; } }
    if (j.notes !== undefined) { if (j.notes === '' || j.notes === null) patch.clearNotes = true; else { const n = clip(j.notes, 2000); if (!n) return 'notes 형식 오류'; patch.notes = n; } }
    if (!Object.keys(patch).length) return '바꿀 항목이 없어요';
    if (j.series !== undefined) {
      const series = parseYmd(j.series);
      return series ? { op: 'update', id: j.id, eventId: j.eventId, patch, series } : 'series 는 조회한 회차의 날짜(YYYY-MM-DD)여야 해요';
    }
    return { op: 'update', id: j.id, eventId: j.eventId, patch };
  }
  return '지원하지 않는 요청이에요';
}

/**
 * 수정 요청을 일정에 적용한다. 고칠 수 없으면 사람이 읽을 이유.
 * 반복 일정은 series 가 있을 때만 전체 회차를 함께 고친다. 시작을 바꾸면 그 회차가 움직인 만큼 첫 회차도 옮겨서, 지난 회차가 사라지지 않는다.
 */
export function applyUpdate(cur: CalEvent, c: Extract<AssistantCmd, { op: 'update' }>, now: Date = new Date()): CalEvent | string {
  const p = c.patch;
  if (cur.lunar) return '음력 일정은 캘린더 앱에서 직접 수정해 주세요.';
  const repeating = cur.repeat !== 'none';
  if (repeating && !c.series) return '반복 일정은 한 회차만 바꿀 수 없어요. 모든 회차를 함께 바꾸거나, 캘린더 앱에서 직접 수정해 주세요.';
  const allDay = p.allDay ?? cur.allDay;
  const oldStart = new Date(cur.start);
  const oldEnd = new Date(cur.end);
  let from = oldStart; // 고치려는 회차의 지금 시작
  let to = oldEnd;
  if (repeating) {
    const day = c.series!;
    const next = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
    const occ = expand([cur], day, next).find((o) => o.start >= day && o.start < next);
    if (!occ) return '그 날짜에는 이 반복 일정의 회차가 없어요. 일정을 다시 조회해 주세요.';
    from = occ.start;
    to = occ.end;
  }
  let start = p.start ?? from;
  let end = p.end ?? (p.start ? new Date(p.start.getTime() + (to.getTime() - from.getTime())) : to);
  if (allDay) { start = startOfDay(start); end = startOfDay(end); }
  else if (!p.end && !p.start && p.allDay === false) end = new Date(start.getTime() + 3_600_000);
  if (end < start) return '끝이 시작보다 앞서요';
  if (repeating) {
    const days = Math.round((startOfDay(start).getTime() - startOfDay(from).getTime()) / 86_400_000);
    const byDay = parseRule(cur.recurrence)?.byDay.length ?? 0;
    if (days !== 0 && byDay > 1) return '여러 요일에 반복되는 일정은 날짜를 옮길 수 없어요. 캘린더 앱에서 직접 수정해 주세요.';
    const dur = end.getTime() - start.getTime();
    let first = new Date(oldStart.getFullYear(), oldStart.getMonth(), oldStart.getDate() + days);
    if (days !== 0 && (cur.repeat === 'monthly' || cur.repeat === 'yearly')) {
      // 매월·매년 반복은 움직인 일수를 더하면 첫 회차의 달 길이에 따라 다른 날이 되므로, 목표 날짜를 첫 회차에 직접 맞춘다
      if (byDay) return '"매월 둘째 화요일"처럼 요일로 정한 반복 일정은 날짜를 옮길 수 없어요. 캘린더 앱에서 직접 수정해 주세요.';
      const monthly = cur.repeat === 'monthly';
      if (start.getFullYear() !== from.getFullYear() || (monthly && start.getMonth() !== from.getMonth())) return `반복 일정은 같은 ${monthly ? '달' : '해'} 안에서만 날짜를 옮길 수 있어요. 캘린더 앱에서 직접 수정해 주세요.`;
      const m = monthly ? oldStart.getMonth() : start.getMonth();
      first = new Date(oldStart.getFullYear(), m, start.getDate());
      if (first.getMonth() !== m) return `첫 회차가 있는 달에 ${start.getDate()}일이 없어서 옮길 수 없어요. 캘린더 앱에서 새 반복 일정으로 만들어 주세요.`;
    }
    start = new Date(first.getFullYear(), first.getMonth(), first.getDate(), start.getHours(), start.getMinutes());
    end = new Date(start.getTime() + dur);
  }
  const next: CalEvent = {
    ...cur, title: p.title ?? cur.title, allDay, start: start.toISOString(), end: end.toISOString(),
    location: p.clearLocation ? undefined : p.location ?? cur.location, notes: p.clearNotes ? undefined : p.notes ?? cur.notes,
    updatedAt: now.toISOString(),
  };
  return repeating ? adjustRule(cur, next) : next;
}

/** [from, to] (양 끝 날짜 포함) 에 걸치는 일정을 비서에게 줄 모양으로. 보이는 프로필만, 반복은 회차로 펼침 */
function collect(state: AppState, from: Date, to: Date, cap: number) {
  const hidden = new Set(state.profiles.filter((p) => !p.visible).map((p) => p.id));
  const names = new Map(state.profiles.map((p) => [p.id, p.name]));
  const end = new Date(to.getFullYear(), to.getMonth(), to.getDate() + 1);
  const occ = expand(state.events.filter((e) => !hidden.has(e.profileId)), from, end)
    .filter((o) => o.start < end && (o.end > from || o.start >= from || (o.event.allDay && o.end >= from)));
  const events = occ.slice(0, cap).map((o) => {
    const e = o.event;
    return {
      id: e.id, title: e.title, allDay: e.allDay,
      start: e.allDay ? ymd(o.start) : ymdhm(o.start),
      end: e.allDay ? ymd(o.end) : ymdhm(o.end), // 종일 일정의 end 는 마지막 날(포함)로 저장돼 있다
      ...(e.location ? { location: e.location } : {}),
      profile: names.get(e.profileId) ?? '',
      ...(e.repeat !== 'none' ? { repeat: e.repeat } : {}),
    };
  });
  return { count: occ.length, truncated: occ.length > cap, events };
}

export function eventsResult(state: AppState, from: Date, to: Date) {
  const r = collect(state, from, to, MAX_ITEMS);
  return { from: ymd(from), to: ymd(to), ...r };
}

/**
 * 백그라운드 읽기용 스냅샷 (ContentProvider 가 파일로 제공). 앱이 닫혀 있어도 비서가 읽을 수 있다.
 * 창: 오늘 31일 전 ~ 400일 후. 메모·참석자는 담지 않는다. 일정이 바뀔 때·앱이 앞으로 올 때마다 다시 쓴다.
 */
export const SNAPSHOT_PAST_DAYS = 31;
export const SNAPSHOT_FUTURE_DAYS = 400;
export const SNAPSHOT_CAP = 1500;

export function buildSnapshot(state: AppState, now: Date = new Date()) {
  const today = startOfDay(now);
  const from = new Date(today.getFullYear(), today.getMonth(), today.getDate() - SNAPSHOT_PAST_DAYS);
  const to = new Date(today.getFullYear(), today.getMonth(), today.getDate() + SNAPSHOT_FUTURE_DAYS);
  const r = collect(state, from, to, SNAPSHOT_CAP);
  return { v: 1 as const, app: 'calendar' as const, ts: now.getTime(), from: ymd(from), to: ymd(to), truncated: r.truncated, events: r.events };
}

/** 비서에게 돌려줄 주소. data 는 JSON 문자열 */
export function replyUrl(id: string, payload: unknown): string {
  return `hwetassistant://result?id=${encodeURIComponent(id)}&app=calendar&data=${encodeURIComponent(JSON.stringify(payload))}`;
}
