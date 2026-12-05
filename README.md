# 에듀-루트 (Edu-Route)

**처음 맡은 학교 업무를 위한 1년 업무 지도**

작년 공문을 분석해 올해 12달의 할 일을 보여 주고, 선배 교사의 팁을 붙이고, 메신저로 온 업무 요청은 구글 캘린더 일정으로 바꿔 주는 웹 서비스입니다.

팀 트라이앵글 · 이범석 · 서지형 · 박수임 — AI융합교육 프로젝트

**서비스 주소:** https://teamtriangleproject.vercel.app/

## 주요 기능

| 기능 | 설명 |
|---|---|
| 업무 찾기 | 학교급 · 교육지원청 · 업무 키워드로 업무 지도를 찾아요. 학교마다 다른 업무 이름도 함께 찾아요. |
| 공문 분류 | 에듀파인 문서등록대장 목록을 붙여넣거나 공문 파일을 올리면, 제목을 보고 받을 공문 / 확인 필요 / 받지 않아도 되는 공문으로 나눠요. 규칙으로 먼저 나누고 AI가 한 번 더 확인해요. |
| 공문 분석 | ZIP · PDF · HWPX · ODT · 이미지에서 **브라우저 안에서** 글자를 읽고, 이름 · 전화번호 · 이메일 · 주민번호를 가린 뒤, 가린 글자만 AI에 보내 할 일 · 마감일 · 처리 순서 · 근거 문장을 찾아요. |
| 1년 업무 지도 | 2월~1월 달마다 할 일 카드와 근거 문장, 선배 팁을 보여 줘요. 체크 · 고치기 · 지우기 · Ctrl+Z 되돌리기 · AI에게 업무 물어보기. |
| 메시지 → 캘린더 | 메신저 내용이나 캡처(OCR)에서 할 일 · 날짜 · 시간을 뽑고(‘다음 주 수요일’ 같은 표현 포함), 구글 캘린더에 알림과 함께 등록해요. |
| 로그인(선택) · 공유 | 로그인 없이도 모든 분석 기능을 써요. 로그인하면 캘린더 자동 등록, 기기 간 이어 쓰기, 공유된 지도 · 팁 보기가 돼요. 공유는 동의한 경우에만, 학교명을 지우고 올라가요. |

## AI 사용 방식과 개인정보

```
[브라우저]  파일 → 글자 꺼내기(pdf.js · JSZip · Tesseract) → 개인정보 가리기 → 사용자가 확인
                                                                   │ 가린 글자만
[Vercel 서버 함수 api/analyze.js]  ── GEMINI_API_KEY(서버에만 보관) ──▶  Google Gemini
                                                                   │ 할 일 · 마감일 · 근거(JSON)
[브라우저]  카드로 보여 주고 사용자가 고친 뒤 로드맵에 반영
```

- 원본 파일은 서버로 보내지 않고, 저장하지도 않아요. 카드에는 근거 문장 한 줄만 남아요.
- AI가 응답하지 않거나 무료 한도를 넘으면 **규칙 기반 분석으로 자동 전환**돼요.
- Gemini 무료 요금제는 보낸 글이 서비스 개선에 쓰일 수 있어서, 개인정보를 가린 글자만 보내도록 설계했어요.

## 폴더 구성

```
api/analyze.js      AI 분석 서버 함수 (Vercel · Gemini 호출)
landing/            소개 페이지
prototype/          앱 (HTML · CSS · JavaScript)
  data.js           기본 일정 · 상태 저장(localStorage)
  ai.js             글자 읽기(PDF·HWPX·ODT·OCR) · 개인정보 가리기 · AI 호출 · 규칙 기반 예비 분석
  app.js            화면 · 로드맵 · 선배 팁 · 되돌리기 · AI에게 물어보기
  flows.js          공문 분류 · 공문 분석 단계 · 메시지 → 캘린더 · 내 마감
  cloud.js          Firebase 인증 · Firestore · Google Calendar API
  build.js          한 파일짜리 HTML로 묶기
  serve.js          로컬 서버 (/api/analyze 도 실행)
netlify_배포/       배포 폴더 (Vercel Root Directory · vercel.json 포함)
발표/               기말 발표자료(HTML)와 대본
firestore.rules     Firestore 보안 규칙
```

## 실행 방법

Node.js 18 이상이 필요해요.

```bash
# 개발 폴더에서 (AI까지 쓰려면 GEMINI_API_KEY 환경변수를 함께 지정)
set ROOT=%cd% && set PORT=8766 && node prototype/serve.js
```

Windows에서는 `에듀루트_로컬실행.bat`을 더블클릭해도 돼요. 브라우저에서 http://localhost:8766/landing/ 이 열려요. 키가 없으면 규칙 기반 분석으로 동작해요.

## 배포 (Vercel)

1. `node make-netlify.js` 로 `netlify_배포` 폴더를 새로 만들어요.
2. Vercel 프로젝트의 Root Directory는 `netlify_배포`예요. GitHub에 푸시하면 자동으로 다시 배포돼요.
3. Vercel → Settings → Environment Variables 에 `GEMINI_API_KEY`(Google AI Studio에서 발급)를 넣어요. 다른 모델을 쓰려면 `GEMINI_MODEL`도 넣을 수 있어요.
4. 배포한 주소를 Firebase 콘솔 → Authentication → 승인된 도메인에 추가해야 로그인이 돼요.

## 사용 기술

HTML · CSS · JavaScript (프레임워크 없음) · pdf.js · JSZip · Tesseract.js · Google Gemini API · Vercel Functions · Firebase Authentication · Cloud Firestore · Google Calendar API · Pretendard

> 기본 일정(연구·혁신, 생활·학교폭력)은 학교에서 해마다 돌아가는 일반적인 흐름이에요. 실제 공문을 올리면 그 공문으로 만든 카드로 바뀌어요.
