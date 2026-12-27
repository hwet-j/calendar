import { lunarToSolar } from './lunar';

/**
 * 한국 공휴일(관공서의 공휴일에 관한 규정, 2026-05-01 시행 개정 반영)과 대체공휴일을 계산한다. 인터넷을 쓰지 않는다.
 * - 대체공휴일: 설·추석 연휴는 일요일이나 다른 공휴일과 겹칠 때, 나머지 대상일은 토·일요일이나 다른 공휴일과 겹칠 때 다음 첫 비공휴일.
 *   신정과 현충일은 대상이 아니다. 제도가 바뀐 해부터만 적용한다(제헌절·노동절은 2026년부터 공휴일).
 * - 선거일·임시공휴일은 정부가 그때그때 정하므로 ONCE 표에 적힌 것만 나온다.
 */
export interface Holiday { /** 정식 이름 */ name: string; /** 달력 칸에 쓰는 짧은 이름 */ short: string }

/** 대체공휴일 제도가 처음 시행된 다음 해. 그 전은 규정이 달라 표시하지 않는다 */
export const HOLIDAY_MIN_YEAR = 2014;
export const HOLIDAY_MAX_YEAR = 2049;

const ONCE: Record<string, [string, string]> = {
  '2014-06-04': ['지방선거일', '선거일'], '2015-08-14': ['임시공휴일', '임시'], '2016-04-13': ['국회의원 선거일', '선거일'], '2016-05-06': ['임시공휴일', '임시'],
  '2017-05-09': ['대통령 선거일', '선거일'], '2017-10-02': ['임시공휴일', '임시'], '2018-06-13': ['지방선거일', '선거일'], '2020-04-15': ['국회의원 선거일', '선거일'],
  '2020-08-17': ['임시공휴일', '임시'], '2022-03-09': ['대통령 선거일', '선거일'], '2022-06-01': ['지방선거일', '선거일'], '2024-04-10': ['국회의원 선거일', '선거일'],
  '2024-10-01': ['임시공휴일', '임시'], '2025-01-27': ['임시공휴일', '임시'], '2025-06-03': ['대통령 선거일', '선거일'], '2026-06-03': ['지방선거일', '선거일'],
  '2028-04-12': ['국회의원 선거일', '선거일'],
};

/** 대체공휴일 대상: 연휴는 일요일만, 단일 휴일은 토요일도 본다. from = 대체공휴일이 적용되기 시작한 날 */
type Sub = { sat: boolean; from: string } | null;
interface Base { d: Date; name: string; short: string; sub: Sub; /** 대체공휴일은 이 날 다음부터 찾는다 (연휴면 마지막 날) */ after: Date }

const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const plus = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

function baseOf(y: number): Base[] {
  const out: Base[] = [];
  const one = (d: Date | null, name: string, short: string, sub: Sub) => { if (d) out.push({ d, name, short, sub, after: d }); };
  const three = (mid: Date | null, name: string) => {
    if (!mid) return;
    const after = plus(mid, 1), sub: Sub = { sat: false, from: '2014-01-01' };
    out.push({ d: plus(mid, -1), name: `${name} 연휴`, short: '연휴', sub, after }, { d: mid, name, short: name === '설날' ? '설날' : '추석', sub, after }, { d: after, name: `${name} 연휴`, short: '연휴', sub, after });
  };
  const nat: Sub = { sat: true, from: '2021-08-04' };
  const y23: Sub = { sat: true, from: '2023-05-04' };
  one(new Date(y, 0, 1), '신정', '신정', null);
  three(lunarToSolar(y, { month: 1, day: 1, leap: false }), '설날');
  one(new Date(y, 2, 1), '3·1절', '3·1절', nat);
  if (y >= 2026) one(new Date(y, 4, 1), '노동절', '노동절', { sat: true, from: '2026-05-01' });
  one(new Date(y, 4, 5), '어린이날', '어린이', { sat: true, from: '2014-01-01' });
  one(lunarToSolar(y, { month: 4, day: 8, leap: false }), '부처님오신날', '석탄일', y23);
  one(new Date(y, 5, 6), '현충일', '현충일', null);
  if (y >= 2026) one(new Date(y, 6, 17), '제헌절', '제헌절', { sat: true, from: '2026-05-01' });
  one(new Date(y, 7, 15), '광복절', '광복절', nat);
  three(lunarToSolar(y, { month: 8, day: 15, leap: false }), '추석');
  one(new Date(y, 9, 3), '개천절', '개천절', nat);
  one(new Date(y, 9, 9), '한글날', '한글날', nat);
  one(new Date(y, 11, 25), '성탄절', '성탄절', y23);
  return out.sort((a, b) => a.d.getTime() - b.d.getTime());
}

const cache = new Map<number, Map<string, Holiday>>();

/** 그 해의 공휴일. 키는 YYYY-MM-DD */
export function holidaysOf(y: number): Map<string, Holiday> {
  const hit = cache.get(y);
  if (hit) return hit;
  const map = new Map<string, Holiday>();
  if (y >= HOLIDAY_MIN_YEAR && y <= HOLIDAY_MAX_YEAR) {
    const base = baseOf(y);
    const put = (d: Date, h: Holiday) => { const k = key(d), p = map.get(k); map.set(k, p ? { name: `${p.name} · ${h.name}`, short: p.short } : h); };
    for (const b of base) put(b.d, { name: b.name, short: b.short });
    for (const [k, [name, short]] of Object.entries(ONCE)) if (k.startsWith(`${y}-`)) map.set(k, { name, short });
    // 겹친 날짜마다 대체공휴일은 하루다 (2025-05-05 어린이날·부처님오신날 → 5/6 하루)
    const done = new Set<string>();
    for (const b of base) {
      const k = key(b.d);
      if (!b.sub || done.has(k) || k < b.sub.from) continue;
      const day = b.d.getDay();
      const twice = base.filter((x) => key(x.d) === k).length > 1;
      if (!(day === 0 || (b.sub.sat && day === 6) || twice)) continue;
      done.add(k);
      let s = plus(b.after, 1);
      while (s.getDay() === 0 || s.getDay() === 6 || map.has(key(s))) s = plus(s, 1);
      const label = b.name.replace(' 연휴', '');
      map.set(key(s), { name: `대체공휴일(${label})`, short: '대체' });
    }
  }
  cache.set(y, map);
  return map;
}

export const holidayOf = (d: Date): Holiday | undefined => holidaysOf(d.getFullYear()).get(key(d));
