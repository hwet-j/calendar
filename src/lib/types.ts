export type Repeat = 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly';

/** 음력 날짜 (월/일/윤달 여부) */
export interface LunarDate { month: number; day: number; leap: boolean }

export interface Profile {
  id: string;
  name: string;
  color: string;
  /** 위젯/뷰에 표시할지 여부 (모든 프로필 보기 토글용) */
  visible: boolean;
}

export interface CalEvent {
  id: string;
  profileId: string;
  title: string;
  /** ISO 문자열 */
  start: string;
  end: string;
  allDay: boolean;
  location?: string;
  notes?: string;
  /** 일정 개별 색상(hex). 없으면 프로필 색을 사용 */
  color?: string;
  repeat: Repeat;
  /** 시작 몇 분 전에 알림 (undefined = 알림 없음) */
  reminderMinutes?: number;
  /** 구글 캘린더의 '기본 알림'을 따름 (구글에서 가져온 일정이 기본 알림을 쓰는 경우). 앱에서 알림을 직접 고르면 false */
  remindersDefault?: boolean;
  /** 공유 대상 이메일 (구글 캘린더 초대 / 공유 시 사용) */
  attendees: string[];
  /** 설정되면 음력 기준 일정. repeat='yearly'면 매년 같은 음력 날짜에 반복 (예: 음력 생일) */
  lunar?: LunarDate;
  googleId?: string;
  /** 구글에 아직 반영되지 못한 로컬 변경이 있음 (다음 동기화 때 먼저 올림, 구글 버전으로 덮어쓰지 않음) */
  pendingSync?: boolean;
  /** 구글·ICS 에서 온 원래 반복 규칙(RRULE 줄들). 간격·종료일·요일을 지키기 위해 그대로 보관한다. 없으면 repeat 대로 끝없이 반복 */
  recurrence?: string[];
  /** 반복에서 빠진 회차의 원래 시작 시각(ISO). 구글에서 한 회차만 지우거나 옮긴 경우 */
  skip?: string[];
  updatedAt: string;
}

/** 화면 테마: 시스템 설정을 따르거나, 라이트/다크/블랙(완전한 검정, OLED용) 고정 */
export type ThemeChoice = 'system' | 'light' | 'dark' | 'black';

export interface AppState {
  profiles: Profile[];
  events: CalEvent[];
  /** null = 모든 프로필 */
  activeProfileId: string | null;
  /** 달력 칸에 음력 날짜 표시 */
  showLunar?: boolean;
  /** 앱과 홈 위젯의 화면 테마 (기본: 시스템) */
  theme?: ThemeChoice;
  google: { connected: boolean; email?: string; lastSync?: string };
}

export interface Occurrence {
  event: CalEvent;
  start: Date;
  end: Date;
}
