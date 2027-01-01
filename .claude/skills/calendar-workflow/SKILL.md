---
name: calendar-workflow
description: 캘린더 앱(com.hwetj.calendar, Expo SDK 58, 일정·반복·음력·구글 연동·홈 위젯)을 수정할 때 읽는 작업 규칙. 일정 로직, 위젯, 구글 OAuth, 비서 연동, 빌드 전에 사용.
---

# 캘린더 앱 작업 규칙
Expo Router 앱. 먼저 `AGENTS.md`(Expo API 는 기억 말고 `docs.expo.dev/versions/v58.0.0/` 확인)와 `README.md` 를 읽는다.

## 구조
- `src/lib/` 도메인 로직(날짜·반복 전개·음력·프로필 필터·ICS·구글 API·알림·저장소 `store.tsx`·`assistantQuery`·`assistantShare`·`prefill`). 로직은 여기에 두고 `__tests__/` 로 검증한다.
- `src/app/` 화면(`(tabs)/` 달력·메모, `memo/`, `event/`, `profiles`, `settings`, `assistant`, `copy/`). 화면 밖 코드(컴포넌트·훅·유틸)를 `src/app/` 안에 넣지 않는다.
- `src/widget/` Android 홈 위젯(`react-native-android-widget`, 달력 ⇄ 오늘 일정). 크기에 따라 헤더·막대 줄 수가 달라지므로 위젯 변경은 `__tests__/widget.test.tsx` 도 같이 본다.
- `modules/assistant-share/` 로컬 Expo 모듈(Kotlin ContentProvider + 스냅샷 `AssistantSnapshotStore`).
- 저장은 async-storage(SQLite 아님). 메모(`lib/memo.ts`, `lib/memoStore.tsx`)는 일정과 다른 키에 두고, 구글 동기화·일정 공유·비서 스냅샷에 넣지 않는다(백업 .ics 에만). `ios/`·`android/` 는 CNG 로 생성되므로 직접 만들거나 고치지 않고 `app.json`/config plugin 으로 설정한다.

## 비서 연동 (`calendarapp://assistant?cmd=<URL인코딩 JSON>`)
- 요청 `{v:1,id,ts,op,…}`: 같은 id·10분 지난 요청은 무시. op 는 `query`+`what:'events'`(기본 오늘~14일, 최대 92일·150건)와 `show`+`date` 뿐.
- 응답은 명시적 인텐트 `hwetassistant://result?…` 로 **`com.hwetj.assistant` 패키지에만** 보낸다. 요청 값으로 대상을 바꾸지 않는다.
- 응답/스냅샷에는 제목·시간·장소·프로필만. **메모·참석자 이메일은 넣지 않는다.** 일정 쓰기는 값이 채워진 폼(`prefill`)까지만, 저장은 사용자가 누른다.
- ContentProvider authority `com.hwetj.calendar.assistant`, 메서드 `snapshot`, 호출자가 `com.hwetj.assistant` 일 때만(`getCallingPackage`+uid) 응답, 아니면 `forbidden`; 스냅샷 없으면 `no_snapshot`. 읽기 전용(query/insert/update/delete 는 null/0).
- 스냅샷은 일정 변경 때(1초 디바운스)와 앞으로 올 때 다시 쓴다. 날짜 기준 값이 낡을 수 있으니 `ts` 로 신선도를 본다.

## 구글 연동
- OAuth 클라이언트 ID 는 비밀값이 아니며 GitHub 저장소 **Variables** `GOOGLE_CLIENT_ID_ANDROID`(로컬은 `.env` 의 `EXPO_PUBLIC_GOOGLE_CLIENT_ID_ANDROID`)로 주입한다. 코드·커밋에 직접 박지 않는다.
- 패키지명 `com.hwetj.calendar` 와 APK 서명 SHA-1 이 클라이언트에 등록돼 있어야 로그인된다. 서명 키를 바꾸면 구글 콘솔 설정도 바꿔야 한다.
- 동기화는 수동. 삭제는 앱에서 삭제할 때만 구글에 반영.

## 음력
`src/lib/lunar.ts` 는 `korean-lunar-calendar` 기반이고 `scripts/verify-lunar` 로 1950~2050 전체를 대조해 불일치 0건을 확인한 상태다. 음력 로직을 바꾸면 이 검증을 다시 돌린다. 한국 음력은 KST 기준이라 중국 음력과 하루 다를 수 있다(정상).

## 확인
- `npx tsc --noEmit` 과 `TZ=Asia/Seoul npx jest` (CI 와 동일). 날짜 로직은 시간대에 민감하다. 린트는 `npx expo lint`.
- 패키지 추가는 `npx expo install <pkg>` (SDK 호환 버전).
- 빌드: `.github/workflows/build-apk.yml`(push/수동) → prebuild → arm64 release APK → Releases `apk-<번호>`(prerelease). 머지 후 main 빌드의 `head_sha` 를 확인.
- 알려진 한계: iOS 위젯 없음, 실시간 공유 없음, UI 실기기 검증은 아직 안 됨.

## 커밋 / PR (반드시)
- 작성자는 정회창 / hwet-j (`81364742+hwet-j@users.noreply.github.com`). 로컬 git 설정이 다르면 `-c user.name=정회창 -c user.email=81364742+hwet-j@users.noreply.github.com` 로 지정.
- Claude 표기 금지: Co-Authored-By, 세션 링크, "Generated with" 문구, 모델 이름을 커밋·PR·코드 주석에 넣지 않는다.
- 브랜치 이름에 "claude" 금지. main 에 직접 푸시하지 않고 브랜치 → PR.
- GitHub 는 `gh api` REST 만 사용(GraphQL·`gh pr` 불가). 원격 브랜치 삭제 금지.
- PR 생성: `gh api repos/hwet-j/calendar/pulls -f title=… -f head=… -f base=main -f body=…`
- CI 실패는 원인 분석 후 수정. 재실행은 1회까지. 테스트를 끄거나 건너뛰지 않는다.
- 사용자가 "머지해줘"라고 할 때만 머지: `gh api -X PUT repos/hwet-j/calendar/pulls/N/merge -f merge_method=squash -f commit_title=…`
- 머지 후 main 빌드는 머지 커밋의 `head_sha` 로 찾아서 기다린다.

## 응답 방식
- 짧게. 시간은 KST. 확인한 것과 못 한 것을 구분하고, 실기기 확인이 없으면 한 줄로 밝힌다.
- 공식 문서 기준으로 답한다. 개인정보를 외부 서비스로 보내지 않는다.
