/**
 * 메모: 할 일(기한은 선택) · 기록(있었던 일, 날짜가 붙음) · 목표·약속(기한 없음).
 * 일정과 따로 저장하고, 구글 동기화·일정 공유·비서 스냅샷에는 넣지 않는다. 백업 파일(.ics)에는 넣는다.
 */
import { addDays, dayKey } from './dates';
import { dateOnly, esc, parseDate, unesc, utc } from './icsText';

export type MemoKind = 'todo' | 'log' | 'goal';
export interface Memo {
  id: string;
  kind: MemoKind;
  text: string;
  /** YYYY-MM-DD. 할 일은 기한(없을 수 있음), 기록은 있었던 날. 목표에는 없다 */
  date?: string;
  /** 완료한 시각(ISO). 할 일·목표만 */
  done?: string;
  createdAt: string;
  updatedAt: string;
}
export type MemoFilter = 'all' | MemoKind;
export const KIND_LABEL: Record<MemoKind, string> = { todo: '할 일', log: '기록', goal: '목표·약속' };
export const KINDS: MemoKind[] = ['todo', 'log', 'goal'];
/** 일정으로 옮길 때 일정 메모에 그대로 들어갈 수 있는 길이 */
export const MAX_TEXT = 2000;

const DOW = ['일', '월', '화', '수', '목', '금', '토'];
const isKey = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
export const keyToDate = (k: string) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };

/** 종류에 맞지 않는 값을 정리한다: 기록에는 날짜가 꼭 있고 완료가 없으며, 목표에는 날짜가 없다 */
export function fit(m: Memo, today: string): Memo {
  const { date, done, ...rest } = m;
  if (m.kind === 'log') return { ...rest, date: date ?? today };
  if (m.kind === 'goal') return { ...rest, ...(done ? { done } : {}) };
  return { ...rest, ...(date ? { date } : {}), ...(done ? { done } : {}) };
}

export function newMemo(id: string, kind: MemoKind, text: string, now = new Date(), date?: string): Memo {
  const at = now.toISOString();
  return fit({ id, kind, text: text.trim(), date, createdAt: at, updatedAt: at }, dayKey(now));
}

/** 종류를 바꾼다. 기록의 날짜는 기한이 아니므로 할 일로 바꾸면 지운다 */
export function changeKind(m: Memo, kind: MemoKind, today: string): Memo {
  if (m.kind === kind) return m;
  return fit({ ...m, kind, ...(m.kind === 'log' ? { date: undefined } : {}) }, today);
}

/** 편집 화면에서 종류를 바꾼다. 잘못 눌렀다 되돌리면 그 종류였을 때의 날짜·완료가 돌아오도록 stash 에 기억한다 */
export function switchKind(m: Memo, kind: MemoKind, stash: Partial<Record<MemoKind, Pick<Memo, 'date' | 'done'>>>, today: string): Memo {
  if (m.kind === kind) return m;
  stash[m.kind] = { date: m.date, done: m.done };
  const was = stash[kind];
  return was ? fit({ ...m, kind, ...was }, today) : changeKind(m, kind, today);
}

/**
 * 편집한 내용을 지금 저장된 것에 합친다. 편집하는 사이 밖에서 고친 항목은 살리고 여기서 바꾼 항목만 넣는다.
 * base = 편집을 시작할 때(또는 마지막으로 저장했을 때)의 메모, 새 메모면 없음. 밖에서 지웠으면 null (되살리지 않는다)
 */
export function mergeEdit(cur: Memo | undefined, base: Memo | undefined, edit: Memo, today: string): Memo | null {
  if (!base) return fit(edit, today);
  if (!cur) return null;
  const when = edit.kind !== base.kind || edit.date !== base.date;
  return fit({
    ...cur, updatedAt: edit.updatedAt, text: edit.text !== base.text ? edit.text : cur.text,
    ...(when ? { kind: edit.kind, date: edit.date } : {}), ...(edit.done !== base.done ? { done: edit.done } : {}),
  }, today);
}

export const toggleDone = (m: Memo, now = new Date()): Memo =>
  m.kind === 'log' ? m : { ...m, done: m.done ? undefined : now.toISOString(), updatedAt: now.toISOString() };

/** 저장소에서 읽은 값. 모양이 맞는 것만 남긴다 */
export function parseMemos(raw: string): Memo[] {
  const j = JSON.parse(raw) as { memos?: unknown };
  if (!Array.isArray(j?.memos)) throw new Error('memos');
  return (j.memos as Memo[]).filter((m) => m && typeof m.id === 'string' && typeof m.text === 'string' && KINDS.includes(m.kind)
    && (m.date === undefined || isKey(m.date)) && (m.kind !== 'log' || isKey(m.date)));
}

const str = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const byCreated = (a: Memo, b: Memo) => str(b.createdAt, a.createdAt);

export type MemoRowItem =
  | { type: 'head'; key: string; title: string; count: number }
  | { type: 'day'; key: string; title: string }
  | { type: 'memo'; key: string; memo: Memo }
  | { type: 'done'; key: string; count: number; open: boolean };

export function matches(m: Memo, query: string): boolean {
  const q = query.trim().toLowerCase();
  return !q || m.text.toLowerCase().includes(q);
}

/**
 * 메모 탭에 보일 줄. 목표·약속 → 할 일 → 기록 → 완료한 것 순서.
 * 찾는 중에는 완료한 것도 펼쳐서 보여 준다.
 */
export function memoRows(memos: Memo[], filter: MemoFilter, query: string, showDone: boolean, today: string): MemoRowItem[] {
  const hit = memos.filter((m) => (filter === 'all' || m.kind === filter) && matches(m, query));
  const of = (k: MemoKind) => hit.filter((m) => m.kind === k && !m.done);
  const out: MemoRowItem[] = [];
  const add = (l: Memo[]) => l.forEach((memo) => out.push({ type: 'memo', key: memo.id, memo }));
  const head = (k: MemoKind, l: Memo[]) => { if (filter === 'all') out.push({ type: 'head', key: `h-${k}`, title: KIND_LABEL[k], count: l.length }); };
  const goals = of('goal').sort(byCreated);
  if (goals.length) { head('goal', goals); add(goals); }
  const todos = of('todo').sort((a, b) => str(a.date ?? '9999', b.date ?? '9999') || byCreated(a, b));
  if (todos.length) { head('todo', todos); add(todos); }
  const logs = of('log').sort((a, b) => str(b.date!, a.date!) || byCreated(a, b));
  if (logs.length) {
    head('log', logs);
    let day = '';
    for (const memo of logs) {
      if (memo.date !== day) { day = memo.date!; out.push({ type: 'day', key: `d-${day}`, title: dateLabel(day, today) }); }
      out.push({ type: 'memo', key: memo.id, memo });
    }
  }
  const done = hit.filter((m) => m.done).sort((a, b) => str(b.done!, a.done!));
  if (done.length) {
    const open = showDone || !!query.trim();
    out.push({ type: 'done', key: 'done', count: done.length, open });
    if (open) add(done);
  }
  return out;
}

/** 달력에서 고른 날에 보일 메모: 그날까지인 할 일(안 한 것 먼저)과 그날의 기록 */
export function memosOn(memos: Memo[], key: string): Memo[] {
  const l = memos.filter((m) => m.date === key);
  const rank = (m: Memo) => (m.kind === 'log' ? 2 : m.done ? 1 : 0);
  return l.sort((a, b) => rank(a) - rank(b) || str(a.createdAt, b.createdAt));
}

/** 달력 칸에 점을 찍을 날짜: 안 끝난 할 일의 기한과 기록이 있는 날 */
export const markedDays = (memos: Memo[]) => new Set(memos.filter((m) => m.date && !m.done).map((m) => m.date!));

export function dateLabel(key: string, today: string): string {
  const d = keyToDate(key), t = keyToDate(today);
  if (key === today) return '오늘';
  if (key === dayKey(addDays(t, 1))) return '내일';
  if (key === dayKey(addDays(t, -1))) return '어제';
  return `${d.getFullYear() === t.getFullYear() ? '' : `${d.getFullYear()}년 `}${d.getMonth() + 1}월 ${d.getDate()}일 (${DOW[d.getDay()]})`;
}

/** 할 일의 기한 표시. 지났으면 late */
export function dueLabel(m: Memo, today: string): { text: string; late: boolean } | null {
  if (m.kind !== 'todo' || !m.date) return null;
  const late = !m.done && m.date < today;
  return { text: late ? `${dateLabel(m.date, today)} · 지남` : `${dateLabel(m.date, today)}까지`, late };
}

/** 일정 만들기 화면에 채울 값. 첫 줄이 제목, 나머지가 메모. 첫 줄이 제목 길이를 넘으면 전체를 메모에도 남긴다 */
export function toEventParams(m: Memo): Record<string, string> {
  const [line, ...rest] = m.text.trim().split('\n');
  const first = line.trim(), notes = first.length > 200 ? m.text.trim() : rest.join('\n').trim();
  return { memo: m.id, title: first.slice(0, 200), ...(notes ? { notes } : {}), ...(m.date ? { start: m.date, allDay: '1' } : {}) };
}

// ---- 백업 (.ics): 할 일·목표는 VTODO, 기록은 VJOURNAL 로 넣는다. 다른 달력 앱은 모르는 항목이면 건너뛴다

export function memoLines(memos: Memo[]): string[] {
  const out: string[] = [];
  for (const m of memos) {
    const c = m.kind === 'log' ? 'VJOURNAL' : 'VTODO';
    out.push(`BEGIN:${c}`, `UID:${m.id}@calendar-memo`, `X-MEMO:${m.kind}`, `DTSTAMP:${utc(new Date(m.updatedAt))}`, `CREATED:${utc(new Date(m.createdAt))}`,
      `SUMMARY:${esc(m.text.split('\n')[0])}`, `DESCRIPTION:${esc(m.text)}`);
    if (m.date) out.push(`${m.kind === 'log' ? 'DTSTART' : 'DUE'};VALUE=DATE:${dateOnly(keyToDate(m.date))}`);
    if (m.done) out.push('STATUS:COMPLETED', `COMPLETED:${utc(new Date(m.done))}`);
    out.push(`END:${c}`);
  }
  return out;
}

/** 이 앱이 백업한 메모만 읽는다 (X-MEMO 가 있는 것) */
export function memosFromICS(text: string, today: string): Memo[] {
  const out: Memo[] = [];
  let cur: Record<string, string> | null = null;
  for (const line of text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)) {
    if (line === 'BEGIN:VTODO' || line === 'BEGIN:VJOURNAL') { cur = {}; continue; }
    if (line === 'END:VTODO' || line === 'END:VJOURNAL') {
      const kind = cur?.['X-MEMO'] as MemoKind, id = /^(.+)@calendar-memo$/.exec(cur?.UID ?? '')?.[1];
      if (cur && id && KINDS.includes(kind) && cur.DESCRIPTION) {
        const at = (k: string) => { const d = cur?.[k] ? parseDate(cur[k]).d : null; return d && !Number.isNaN(d.getTime()) ? d : null; };
        const day = at('DUE') ?? at('DTSTART'), done = at('COMPLETED'), stamp = at('DTSTAMP') ?? new Date();
        out.push(fit({ id, kind, text: unesc(cur.DESCRIPTION), date: day ? dayKey(day) : undefined, done: done?.toISOString(),
          createdAt: (at('CREATED') ?? stamp).toISOString(), updatedAt: stamp.toISOString() }, today));
      }
      cur = null; continue;
    }
    if (!cur) continue;
    const i = line.indexOf(':');
    if (i > 0) { const k = line.slice(0, i).split(';')[0]; if (!(k in cur)) cur[k] = line.slice(i + 1); }
  }
  return out;
}

/** 백업에서 되돌리기. 이미 있는 메모는 지금 것을 그대로 둔다 */
export function mergeMemos(cur: Memo[], incoming: Memo[]): { list: Memo[]; added: number; dup: number } {
  const have = new Set(cur.map((m) => m.id));
  const fresh = incoming.filter((m) => !have.has(m.id) && have.add(m.id));
  return { list: fresh.length ? [...cur, ...fresh] : cur, added: fresh.length, dup: incoming.length - fresh.length };
}
