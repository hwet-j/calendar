/** 왼쪽으로 끌면 이전 달, 오른쪽으로 끌면 다음 달. 방향을 바꾸려면 두 값을 서로 바꾼다 */
const LEFT = -1, RIGHT = 1;

/** 가로로 끄는 중인지. 날짜 탭과 세로 스크롤을 방해하지 않게, 어느 정도 움직였고 가로가 뚜렷할 때만 */
export const isMonthSwipe = (dx: number, dy: number) => Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.5;

/** 손을 뗐을 때 넘길 달 수(-1, 0, 1). 충분히 끌었거나, 짧아도 같은 방향으로 빠르게 튕겼을 때만 넘긴다. vx 는 px/ms */
export function swipeMonths(dx: number, vx: number): -1 | 0 | 1 {
  const flick = Math.abs(dx) > 20 && Math.abs(vx) > 0.4 && Math.sign(vx) === Math.sign(dx);
  if (Math.abs(dx) < 60 && !flick) return 0;
  return dx < 0 ? LEFT : RIGHT;
}
