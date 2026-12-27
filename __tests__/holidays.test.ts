import { holidayOf, holidaysOf } from '../src/lib/holidays';

const days = (y: number) => [...holidaysOf(y).keys()].sort().map((k) => k.slice(5).replace('-', '/')).join(' ');

describe('한국 공휴일', () => {
  test('2027년: 월력요항의 대체공휴일 7일과 같다', () => {
    const sub = [...holidaysOf(2027)].filter(([, h]) => h.short === '대체').map(([k]) => k.slice(5)).sort();
    expect(sub).toEqual(['02-09', '05-03', '07-19', '08-16', '10-04', '10-11', '12-27']);
    expect(days(2027)).toBe('01/01 02/06 02/07 02/08 02/09 03/01 05/01 05/03 05/05 05/13 06/06 07/17 07/19 08/15 08/16 09/14 09/15 09/16 10/03 10/04 10/09 10/11 12/25 12/27');
  });
  test('2025·2026년 실제 공휴일', () => {
    expect(days(2025)).toBe('01/01 01/27 01/28 01/29 01/30 03/01 03/03 05/05 05/06 06/03 06/06 08/15 10/03 10/05 10/06 10/07 10/08 10/09 12/25');
    expect(days(2026)).toBe('01/01 02/16 02/17 02/18 03/01 03/02 05/01 05/05 05/24 05/25 06/03 06/06 07/17 08/15 08/17 09/24 09/25 09/26 10/03 10/05 10/09 12/25');
    expect(holidayOf(new Date(2025, 4, 5))!.name).toBe('어린이날 · 부처님오신날');
  });
  test('제도가 바뀐 해를 지킨다: 2017 추석·개천절 겹침, 2021 국경일부터, 2022 성탄절은 아직', () => {
    expect(holidayOf(new Date(2017, 9, 6))!.name).toMatch(/대체공휴일/);
    expect(holidayOf(new Date(2021, 2, 2))).toBeUndefined();
    expect(holidayOf(new Date(2021, 7, 16))!.short).toBe('대체');
    expect(holidayOf(new Date(2022, 11, 26))).toBeUndefined();
    expect(holidayOf(new Date(2025, 6, 17))).toBeUndefined();
    expect(holidaysOf(2013).size).toBe(0);
  });
  test('2028년 추석 연휴와 개천절이 겹치면 연휴 다음 날 하루만 쉰다', () => {
    expect([...holidaysOf(2028)].filter(([k, h]) => k.startsWith('2028-10') && h.short === '대체').map(([k]) => k)).toEqual(['2028-10-05']);
  });
});
