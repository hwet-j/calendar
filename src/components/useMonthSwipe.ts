import { useLayoutEffect, useRef } from 'react';
import { Animated, PanResponder } from 'react-native';
import { isMonthSwipe, swipeMonths } from '../lib/swipe';

/**
 * 달력을 좌우로 끌어 달을 넘긴다. 끄는 동안 달력이 손가락을 따라오고, 놓으면 새 달이 끌던 방향에서 짧게 밀려 들어온다.
 * month 는 지금 보이는 달을 나타내는 값. 바뀐 달이 그려진 뒤에 밀려 들어오게 한다
 */
export function useMonthSwipe(month: number, onMove: (months: number) => void) {
  const latest = useRef(onMove);
  latest.current = onMove;
  const x = useRef(new Animated.Value(0)).current;
  const enter = useRef(0); // 새 달이 들어올 위치 (0 = 끌어서 넘긴 것이 아님)
  const settle = (duration: number) => Animated.timing(x, { toValue: 0, duration, useNativeDriver: true }).start();
  useLayoutEffect(() => {
    if (!enter.current) return;
    x.setValue(enter.current);
    enter.current = 0;
    settle(140);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month]);
  const pan = useRef(PanResponder.create({
    // 날짜 칸을 누른 채 끌어도 받을 수 있게 capture 단계에서 가져온다. 두 손가락은 무시
    onMoveShouldSetPanResponderCapture: (_, g) => g.numberActiveTouches === 1 && isMonthSwipe(g.dx, g.dy),
    onPanResponderTerminationRequest: () => false,
    onPanResponderMove: (_, g) => x.setValue(Math.max(-90, Math.min(90, g.dx * 0.6))),
    onPanResponderRelease: (_, g) => {
      const n = swipeMonths(g.dx, g.vx);
      if (!n) { settle(120); return; }
      enter.current = g.dx > 0 ? -60 : 60;
      latest.current(n);
    },
    onPanResponderTerminate: () => settle(120),
  })).current;
  return { panHandlers: pan.panHandlers, style: { transform: [{ translateX: x }] } };
}
