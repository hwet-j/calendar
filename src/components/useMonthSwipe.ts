import { useRef } from 'react';
import { Animated, PanResponder } from 'react-native';
import { isMonthSwipe, swipeMonths } from '../lib/swipe';

/** 달력을 좌우로 끌어 달을 넘긴다. 끄는 동안 달력이 손가락을 조금 따라오고, 넘기지 않으면 제자리로 돌아간다 */
export function useMonthSwipe(onMove: (months: number) => void) {
  const latest = useRef(onMove);
  latest.current = onMove;
  const x = useRef(new Animated.Value(0)).current;
  const back = () => Animated.spring(x, { toValue: 0, useNativeDriver: false, speed: 24, bounciness: 0 }).start();
  const pan = useRef(PanResponder.create({
    // 날짜 칸을 누른 채 끌어도 받을 수 있게 capture 단계에서 가져온다. 두 손가락은 무시
    onMoveShouldSetPanResponderCapture: (_, g) => g.numberActiveTouches === 1 && isMonthSwipe(g.dx, g.dy),
    onPanResponderTerminationRequest: () => false,
    onPanResponderMove: (_, g) => x.setValue(Math.max(-48, Math.min(48, g.dx * 0.35))),
    onPanResponderRelease: (_, g) => {
      const n = swipeMonths(g.dx, g.vx);
      back();
      if (n) latest.current(n);
    },
    onPanResponderTerminate: back,
  })).current;
  return { panHandlers: pan.panHandlers, style: { transform: [{ translateX: x }] } };
}
