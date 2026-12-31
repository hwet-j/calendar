import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

/**
 * 화면과 상관없는 무거운 일을 미뤘다가 한 번만 한다. 누르자마자 이어지는 화면 변화가 끊기지 않게 하기 위함.
 * 앱을 켠 직후에는 firstDelay, 그 뒤 deps 가 바뀌면 delay 만큼 기다린다. 기다리는 중에 앱을 떠나면 바로 한다.
 */
export function useDeferred(ready: boolean, work: () => void, deps: unknown[], delay: number, firstDelay: number) {
  const latest = useRef(work);
  latest.current = work;
  const first = useRef(true);
  useEffect(() => {
    if (!ready) return;
    let done = false;
    const run = () => { if (done) return; done = true; clearTimeout(timer); latest.current(); };
    const timer = setTimeout(run, first.current ? firstDelay : delay);
    first.current = false;
    const sub = AppState.addEventListener('change', (st) => { if (st !== 'active') run(); });
    return () => { clearTimeout(timer); sub.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, ...deps]);
}
