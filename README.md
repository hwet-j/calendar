# 캘린더 (Expo / React Native)

타임트리·구글 캘린더를 참고한 일정 관리 앱.

## 화면
| 홈 (라이트) | 홈 (다크) | 일정 | 프로필 |
|---|---|---|---|
| ![](docs/screenshots/home-light.png) | ![](docs/screenshots/home-dark.png) | ![](docs/screenshots/event.png) | ![](docs/screenshots/profiles.png) |

> 웹 렌더링(390×844)으로 캡처한 화면입니다. 다크 모드는 시스템 설정을 따라갑니다.

### 홈 위젯 (Android) — 달력 ⇄ 일정 목록
| 달력 (큰 크기) | 달력 (작은 크기) | 목록으로 전환 |
|---|---|---|
| ![](docs/screenshots/widget-cal-light.png) | ![](docs/screenshots/widget-cal-small.png) | ![](docs/screenshots/widget-agenda-toggle.png) |

- 위젯 하나로 **월간 달력**(앱과 같은 색 막대 표시, 여러 날 일정은 이어진 막대, 오늘 칸 강조, 달력 음력 설정 반영)과 **앞으로 7일 일정 목록**(날짜별 묶음)을 바꿔가며 볼 수 있어요.
- 위젯 안의 `목록`/`달력` 버튼으로 전환하고, `‹ ›`로 달을 넘겨요. 다른 달을 볼 때 나오는 `오늘` 버튼이나 제목을 누르면 이번 달로 돌아와요. 위젯마다 보기 상태가 따로 기억되고, 넘겨 둔 달은 다음 날 이번 달로 돌아와요.
- **날짜 칸을 누르면 앱에서 그 날이**, 일정 막대를 누르면 그 일정이, `+`를 누르면 새 일정 화면이 열려요. 위젯 크기에 따라 막대 줄 수와 글씨 크기가 달라지고(다섯 주인 달은 다섯 줄만 그려 칸을 넓게 써요. 작으면 `+N`을 날짜 옆에), 홈에서 고른 프로필(또는 전체)을 따라가요.
- 위젯 크기는 4×3칸 이상을 권장해요 (달력이 빽빽해져요).

**위젯 크기에 따라 헤더가 적당히 커져요** (왼쪽 330dp → 오른쪽 530dp: 년월 15→20pt, `‹ ›`·`목록`·`+` 버튼도 함께):

![](docs/screenshots/widget-size-compare.png)

> 위젯 트리를 HTML로 근사 렌더링한 미리보기라 실제 런처에서는 폰트/여백이 조금 다를 수 있어요.

### 화면 테마 (시스템 / 라이트 / 다크 / 블랙)
| 설정 | 블랙 테마 홈 | 블랙 위젯 |
|---|---|---|
| ![](docs/screenshots/theme-picker.png) | ![](docs/screenshots/home-black.png) | ![](docs/screenshots/widget-cal-black.png) |

설정 → 화면 테마에서 고르면 **앱과 홈 위젯에 함께** 적용돼요. 시스템은 기기 설정을 따르고, 블랙은 완전한 검정 배경(OLED)이에요. 위젯은 라이트/다크/블랙으로 고정하면 기기 테마와 상관없이 항상 그 테마로 보여요.

### 막대형 일정 표시와 일정 색상
| 월간 달력 (라이트) | 다크 + 음력 | 색상 선택 |
|---|---|---|
| ![](docs/screenshots/bars-light.png) | ![](docs/screenshots/bars-dark-lunar.png) | ![](docs/screenshots/color-event.png) |

- 일정은 구글 캘린더처럼 **색 막대**로 표시되고, 여러 날 일정은 하나의 막대로 이어지며 주가 바뀌면 다음 주에서 이어서 그려집니다.
- 색은 **일정 색 > 프로필 색** 순으로 적용됩니다 (일정에 색을 고르지 않으면 프로필 색).

### 연/월 빠른 이동 · 검색
- 홈 달력을 **오른쪽으로 끌면 이전 달, 왼쪽으로 끌면 다음 달**로 넘어가요. `‹ ›` 버튼도 그대로 쓸 수 있어요.

| 연/월 선택 | 일정 검색 |
|---|---|
| ![](docs/screenshots/jump-picker.png) | ![](docs/screenshots/jump-search.png) |

- 왼쪽 위 `2026 / 11월 ▾`을 누르면 시트가 열려요. 연도를 넘기고 월을 바로 고르거나 "오늘로 이동"을 눌러요.
- 검색창에는 **날짜**(`2027.3`, `2027년 3월`, `2027-03-15`, `3월 5일`)나 **일정 제목·장소·메모**를 입력해요. 결과를 누르면 그 날짜로 이동해요.

### 일정 복사 · 끌어서 옮기기
- **여러 날짜에 복사**: 일정 수정 화면의 "다른 날짜에 복사", 또는 홈 목록에서 카드를 길게 눌렀다 떼면 나오는 메뉴. 달력에서 날짜를 여러 개 눌러 고르면 같은 시간으로 한 번에 만들어요 (불규칙하게 되풀이되는 일정용).
- **끌어서 놓기**: 홈 목록의 일정 카드를 길게 누른 채 달력의 다른 날짜 칸에 놓으면 "복사 / 이동"을 물어봐요. 시각과 길이는 그대로, 날짜만 바뀌어요.
- 반복·음력 일정은 이동할 수 없고 그 날짜에 한 번짜리 사본만 만들어요. 복사본에는 참석자(초대)를 넣지 않아요. 구글 연결 시 구글에도 반영하고, 실패하면 기기에만 저장 후 다음 동기화 때 올려요.

### 음력
| 달력에 음력 표시 | 음력 반복 일정 |
|---|---|
| ![](docs/screenshots/lunar-home.png) | ![](docs/screenshots/lunar-event.png) |

## 기능
- **여러 프로필**: 프로필(나/가족/회사 …)별 색상·이름 관리. 홈 상단 칩으로 *프로필별 보기* 또는 *전체 보기* 전환, 전체 보기에 포함할 프로필은 개별 토글
- **공휴일**: 달력·위젯에 한국 공휴일과 대체공휴일을 빨간 날짜와 이름으로 표시(`src/lib/holidays.ts`, 인터넷 없이 계산). 새로 정해지는 임시공휴일·선거일은 표에 추가해야 나와요
- **음력**: 일정에 음력 날짜 지정, 매년 같은 음력 날짜에 반복(음력 생일·제사 등), 윤달 지원, 달력에 음력 표시 토글
- 월 달력 + 날짜별 일정 목록, 종일/기간/반복(매일·매주·매월·매년) 일정
- **알림**: 일정별 (정각/10분/30분/1시간/하루 전) 로컬 알림, 반복 일정 포함. 알림 탭 시 해당 일정으로 이동. 알림은 앞으로 45일(최대 60개)치만 예약되며, 남은 알림이 있으면 그 하루 전에 앱을 열어 달라고 알려요
- **메모 탭**: 할 일(기한은 선택), 기록(있었던 일, 날짜가 붙음), 목표·약속(기한 없음). 기한과 기록은 달력에 점으로 표시되고 그날을 누르면 보여요. 일정과 따로 저장하고(`calendar-app/memos/v1`) 구글 동기화·일정 공유·비서에는 넘기지 않으며, 백업 파일(.ics 의 VTODO·VJOURNAL)에만 들어가요
- **홈 위젯 (Android)**: 선택한 프로필(또는 전체)의 월간 달력과 앞으로 7일 일정
- **구글 캘린더 연동**: OAuth(PKCE)로 로그인, 양방향 동기화(앱 ⇄ 기본 캘린더)
  - 다른 기기·AI 비서가 구글에서 **지운 일정**은 동기화 때 앱에서도 지워져요. 안전을 위해 동기화 기간(지난 30일~앞으로 1년) 안에 있는 반복·음력이 아닌 일정만 대상이고, 아직 구글에 못 올린 로컬 수정이 있거나 가져온 일정이 하나도 없으면(계정 전환·오류 가능성) 지우지 않아요.
- **공유**: ① 일정에 이메일 추가 → 구글 캘린더 초대 발송 ② `.ics` 내보내기/가져오기(메신저·메일 공유 가능)

## 실행
```bash
npm install
npm test            # 핵심 로직 테스트
npm run typecheck
npx expo start      # Expo Go는 위젯/구글 로그인 제한 → 개발 빌드 권장
```
알림·위젯·구글 로그인은 네이티브 모듈이 필요하므로 개발 빌드로 실행하세요:
```bash
npx expo prebuild
npx expo run:android   # 또는 run:ios
```

## 딥링크로 새 일정 열기 (다른 앱·AI 비서 연동)
`calendarapp://event/new` 에 쿼리를 붙이면 값이 채워진 새 일정 화면이 열려요. **자동 저장은 하지 않고**, 사용자가 저장을 눌러야 등록돼요.

| 파라미터 | 설명 |
|---|---|
| `title` | 제목 (최대 200자) |
| `start`, `end` | `2026-11-27T15:00` 처럼 시간대가 없으면 기기 현지 시각, `2026-12-01` 처럼 날짜만 써도 돼요. `end`가 없거나 `start`보다 앞서면 1시간 뒤. 2000~2100년만 허용 |
| `allDay` | `1` 또는 `true` 면 종일 일정 |
| `location`, `notes` | 장소(200자), 메모(2000자) |

예: `calendarapp://event/new?title=치과&start=2026-11-27T15:00&location=강남`

## AI 비서 연동: 일정 읽기 · 날짜 화면 열기
`calendarapp://assistant?cmd=<URL인코딩 JSON>` (`{v:1, id, ts(ms), op, ...}`, id 중복·10분 지난 요청은 무시)

| op | 동작 |
|---|---|
| `query` + `what:'events'` (`from`, `to` = YYYY-MM-DD, 기본 오늘~14일, 최대 92일) | 그 기간의 일정(반복은 회차로 펼침)을 **비서 앱(`com.hwetj.assistant`)에게만** 돌려줘요. 제목·시간·장소·프로필만 보내고 메모·참석자 이메일은 보내지 않아요. 최대 150건. 데이터는 바꾸지 않아요 |
| `show` + `date` | 그 날짜를 달력에서 열어요 |
| `update` + `eventId` + 바꿀 항목(`title`, `start`, `end`, `allDay`, `location`, `notes`) | 일정을 바로 고쳐요. 반복 일정은 `series`(조회한 회차의 날짜)를 함께 보내면 **모든 회차**를 고치고, 없으면 거절해요. 음력 일정과, 여러 요일·"둘째 화요일" 같은 반복의 날짜 이동은 거절해요 |

응답은 명시적 인텐트(`hwetassistant://result?...`)로 비서 패키지에만 가요. 요청이 응답 대상을 바꿀 수 없어요.

### 앱을 열지 않고 읽기 (백그라운드 스냅샷)
앱은 일정이 바뀔 때(1초 모아서)와 앞으로 올 때마다 **읽기 전용 스냅샷** 파일(`assistant_snapshot.json`, 앱 내부 저장소)을 다시 써요. 비서 앱은 앱을 열지 않고 아래 제공자로 이 스냅샷을 읽어요 (`modules/assistant-share`, 로컬 Expo 모듈).

- 제공자 authority: `com.hwetj.calendar.assistant`, 호출: `ContentResolver.call(Uri.parse("content://com.hwetj.calendar.assistant"), "snapshot", null, null)` → `Bundle{json, ts}`
- **호출자 패키지가 `com.hwetj.assistant` 일 때만** 응답해요(`getCallingPackage` + uid 로 확인). 아니면 `error: "forbidden"`. 스냅샷이 없으면 `no_snapshot`. query/insert/update/delete 는 전부 막혀 있어요.
- 스냅샷: `{v:1, app:'calendar', ts, from, to, truncated, events:[{id,title,allDay,start,end,location?,profile,repeat?}]}` — 창은 오늘 31일 전 ~ 400일 후, 반복은 회차로 펼침, 보이는 프로필만, **메모·참석자 없음**, 최대 1500건(넘으면 `truncated`)
- 앱이 한 번도 실행된 적 없거나 구버전이면 제공자가 없어서, 비서는 위 딥링크(`calendarapp://assistant`) 방식으로 대신해요.

## 구글 연동 설정
1. [Google Cloud Console](https://console.cloud.google.com)에서 프로젝트 생성 → **Google Calendar API** 사용 설정
2. OAuth 동의 화면(Google Auth Platform) 구성: 대상 *외부*, **테스트 사용자에 본인 구글 계정 추가**, 범위 `https://www.googleapis.com/auth/calendar.events` 추가
3. 사용자 인증 정보 → OAuth 클라이언트 ID 만들기 → 유형 **Android**
   - 패키지 이름: `com.hwetj.calendar`
   - SHA-1 인증서 지문: `5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25` (현재 APK 서명 키)
4. 발급된 클라이언트 ID(`xxxx.apps.googleusercontent.com`)를 앱에 주입
   - GitHub Actions 빌드: 저장소 Settings → Secrets and variables → Actions → **Variables** 에 `GOOGLE_CLIENT_ID_ANDROID` 로 추가
   - 로컬 빌드: `.env`의 `EXPO_PUBLIC_GOOGLE_CLIENT_ID_ANDROID`
5. APK를 다시 빌드해 설치 → 설정 → "구글 계정으로 연결"

> 동의 화면이 *테스트* 상태이면 로그인 유지(리프레시 토큰)가 약 7일이라 주기적으로 다시 연결해야 합니다.
> `calendar.events`는 민감 범위라 일반 공개하려면 구글 앱 인증이 필요합니다(개인 사용은 테스트 상태로 충분).

## 구조
- `src/lib` 도메인 로직(날짜·반복 전개·음력·프로필 필터·ICS·구글 API·알림·저장소) — `__tests__`에서 검증
- `src/app` Expo Router 화면 (`(tabs)/` 달력·메모 탭, 일정·메모 편집, 프로필, 설정)
- `src/widget` Android 홈 위젯 (`react-native-android-widget`)

## 알려진 한계 / 다음 단계
- iOS 홈 위젯 미구현 (`expo-widgets` 도입 예정)
- 앱 사용자끼리의 실시간 공유(자체 서버)는 미구현 — 현재는 구글 초대/.ics 방식
- 구글 동기화는 수동(설정 → 지금 동기화), 삭제 동기화는 앱에서 삭제 시에만 반영
- 시뮬레이터/실기기 UI 검증은 아직 못 했고, 타입체크·로직 테스트·Android 번들 빌드까지 확인함

## 음력 정확도 검증
`src/lib/lunar.ts`는 `korean-lunar-calendar`(한국천문연구원 기준 데이터)를 사용하고, `scripts/verify-lunar`의 **천문 계산(KST 삭 + 중기 + 무중월 윤달)** 과 1950-01-01~2050-12-31 **36,890일 전체**를 대조해 불일치 0건을 확인했습니다. 한국 음력은 한국 표준시 기준이라 중국 음력과 하루 다를 수 있습니다(예: 2028 설날은 한국 1/27, 중국 1/26).
