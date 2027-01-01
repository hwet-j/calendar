import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { sameDay } from '../lib/dates';

/** 오늘. 날짜가 바뀐 뒤 앱으로 돌아오면 새 값이 된다 */
export function useToday() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') setNow((p) => (sameDay(p, new Date()) ? p : new Date())); });
    return () => sub.remove();
  }, []);
  return now;
}
