/** 구글·ICS 반복 규칙(RRULE) 중 앱이 이해하는 부분 */
export interface Rule { freq: 'daily' | 'weekly' | 'monthly' | 'yearly'; interval: number; count?: number; until?: Date; byDay: { nth: number; day: number }[] }

const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

export function parseRule(lines: string[] | undefined): Rule | null {
  const line = lines?.find((l) => /FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)/.test(l));
  if (!line) return null;
  const p = new Map(line.replace(/^RRULE:/, '').split(';').map((x) => x.split('=') as [string, string]));
  const u = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(p.get('UNTIL') ?? '');
  let until: Date | undefined;
  if (u) {
    const [y, mo, d, h, mi, s] = u.slice(1, 7).map(Number);
    // 날짜만 있으면 그날까지 포함한다
    until = u[4] === undefined ? new Date(y, mo - 1, d, 23, 59, 59) : u[7] ? new Date(Date.UTC(y, mo - 1, d, h, mi, s)) : new Date(y, mo - 1, d, h, mi, s);
  }
  const byDay = (p.get('BYDAY') ?? '').split(',').flatMap((x) => {
    const m = /^([+-]?\d+)?(SU|MO|TU|WE|TH|FR|SA)$/.exec(x);
    return m ? [{ nth: Number(m[1] ?? 0), day: DAYS.indexOf(m[2]) }] : [];
  });
  return {
    freq: p.get('FREQ')!.toLowerCase() as Rule['freq'], interval: Math.max(1, Number(p.get('INTERVAL')) || 1),
    count: Number(p.get('COUNT')) || undefined, until, byDay,
  };
}
