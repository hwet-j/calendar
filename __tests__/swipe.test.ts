import { isMonthSwipe, swipeMonths } from '../src/lib/swipe';

test('왼쪽으로 끌면 이전 달, 오른쪽으로 끌면 다음 달', () => {
  expect(swipeMonths(-80, 0)).toBe(-1);
  expect(swipeMonths(80, 0)).toBe(1);
});

test('짧게 끌면 넘기지 않고, 빠르게 튕기면 넘긴다', () => {
  expect(swipeMonths(-40, -0.1)).toBe(0);
  expect(swipeMonths(-40, -0.8)).toBe(-1);
  expect(swipeMonths(40, 0.8)).toBe(1);
  expect(swipeMonths(40, -0.8)).toBe(0); // 끌다가 되돌아온 경우
  expect(swipeMonths(10, 2)).toBe(0);
});

test('날짜 탭의 흔들림과 세로 스크롤은 끌기로 보지 않는다', () => {
  expect(isMonthSwipe(8, 0)).toBe(false);
  expect(isMonthSwipe(20, 60)).toBe(false);
  expect(isMonthSwipe(30, 25)).toBe(false);
  expect(isMonthSwipe(-30, 10)).toBe(true);
});
