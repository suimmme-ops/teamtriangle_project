# 에듀-루트 (Edu-Route)

**처음 맡은 학교 업무를 위한 1년 업무 지도**

작년 공문을 분석해 올해 12달의 할 일을 보여 주고, 선배 교사의 팁을 붙이고, 메신저로 온 업무 요청은 구글 캘린더 일정으로 바꿔 주는 웹 서비스입니다.

팀 트라이앵글 · 이범석 · 서지형 · 박수임 — AI융합교육 프로젝트

## 주요 기능

| 기능 | 설명 |
|---|---|
| 업무 찾기 | 학교급 · 교육지원청 · 업무 키워드로 업무 지도를 찾아요. 학교마다 다른 업무 이름도 함께 찾아요. |
| 공문 분류 | 에듀파인 문서등록대장 목록을 붙여넣으면 받을 공문 / 확인 필요 / 받지 않아도 되는 공문으로 나눠요. ZIP·PDF·HWPX 업로드도 지원해요. |
| 1년 업무 지도 | 2월~1월 달마다 할 일 카드와 근거 공문, 선배 팁을 보여 줘요. 체크 · 고치기 · 지우기 · Ctrl+Z 되돌리기. |
| 메시지 → 캘린더 | 메신저 캡처를 글자 인식(OCR)해서 할 일 · 날짜 · 시간을 뽑고, 구글 캘린더에 알림과 함께 등록해요. |
| 로그인 · 공유 | 구글 로그인으로 기기 간 저장, 동의한 경우에만 공개 업무 카드와 팁을 다른 교사와 공유해요. |

## 폴더 구성

```
landing/            소개 페이지
prototype/          앱 (HTML · CSS · JavaScript)
  data.js           업무 데이터 · 상태 저장(localStorage)
  app.js            화면 · 로드맵 · 선배 팁 · 되돌리기
  flows.js          공문 분류 · ZIP 풀기 · OCR · 할 일/날짜/시간 추출
  cloud.js          Firebase 인증 · Firestore · Google Calendar API
  build.js          한 파일짜리 HTML로 묶기
  serve.js          로컬 서버
netlify_배포/       넷리파이에 그대로 올리는 배포 폴더
발표/               기말 발표자료(HTML)와 대본
firestore.rules     Firestore 보안 규칙
```

## 실행 방법

Node.js가 필요해요.

```bash
# 개발 폴더에서
set ROOT=%cd% && set PORT=8766 && node prototype/serve.js
```

Windows에서는 `에듀루트_로컬실행.bat`을 더블클릭해도 돼요. 브라우저에서 http://localhost:8766/landing/ 이 열려요.

`에듀루트_프로토타입.html`은 한 파일로 묶은 오프라인 버전이에요. 더블클릭으로 열 수 있지만, 구글 로그인은 http 주소에서만 동작해요.

## 배포

- **Netlify:** `netlify_배포` 폴더를 그대로 올려요. 자세한 순서는 [넷리파이_배포_안내.md](넷리파이_배포_안내.md)를 보세요.
- 배포 폴더 다시 만들기: `node make-netlify.js`
- 배포한 주소는 Firebase 콘솔 → Authentication → 승인된 도메인에 추가해야 로그인이 돼요.

## 사용 기술

HTML · CSS · JavaScript (프레임워크 없음) · JSZip · Tesseract.js · Firebase Authentication · Cloud Firestore · Google Calendar API · Pretendard

> 화면의 공문 번호 · 업무 · 팁은 모두 시연용 예시 데이터입니다.
