import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect } from 'react';

/** calendarapp://day/YYYY-MM-DD: 위젯에서 누른 날짜를 홈 달력에서 연다 */
export default function Day() {
  const { date } = useLocalSearchParams<{ date?: string }>();
  const nav = useNavigation();
  useEffect(() => {
    const home = { pathname: '/' as const, params: { date } };
    // 열려 있던 홈으로 돌아간다. 다만 쓰던 일정 화면이 있으면 닫지 않고 그 위에 연다 (뒤로 가면 이어서 쓸 수 있다). 메모는 닫힐 때 저장되므로 닫아도 된다
    const writing = nav.getState()?.routes.some((r) => /^(event|copy)\//.test(r.name));
    if (writing) router.replace(home); else router.dismissTo(home);
  }, [date, nav]);
  return null;
}
