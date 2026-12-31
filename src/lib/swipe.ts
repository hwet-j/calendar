/** 책장을 넘기듯: 오른쪽으로 끌면(좌→우) 이전 달, 왼쪽으로 끌면(우→좌) 다음 달 */
const LEFT = 1, RIGHT = -1;

/** 가로로 끄는 중인지. 날짜 탭과 세로 스크롤을 방해하지 않게, 어느 정도 움직였고 가로가 뚜렷할 때만 */
export const isMonthSwipe = (dx: number, dy: number) => Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.5;

/** 손을 뗐을 때 넘길 달 수(-1, 0, 1). 충분히 끌었거나, 짧아도 같은 방향으로 빠르게 튕겼을 때만 넘긴다. vx 는 px/ms */
export function swipeMonths(dx: number, vx: number): -1 | 0 | 1 {
  const flick = Math.abs(dx) > 20 && Math.abs(vx) > 0.3 && Math.sign(vx) === Math.sign(dx);
  if (Math.abs(dx) < 48 && !flick) return 0;
  return dx < 0 ? LEFT : RIGHT;
}
