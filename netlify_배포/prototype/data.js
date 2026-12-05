/* =========================================================
   에듀-루트 — 공통 유틸 · 상태 · 업무 데이터
   (기본 일정은 일반적인 연간 흐름 · 사용자가 올린 공문으로 채워짐)
   ========================================================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const MONTH_COLORS = Array(12).fill('#eaf4f0');
const TODAY = new Date(); TODAY.setHours(0,0,0,0);
const ymd = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const addDays = n => { const d = new Date(TODAY); d.setDate(d.getDate()+n); return d; };
const dday = s => Math.round((new Date(s+'T00:00:00') - TODAY) / 86400000);
const fmtD = s => { const d = new Date(s+'T00:00:00'); return `${d.getMonth()+1}월 ${d.getDate()}일(${'일월화수목금토'[d.getDay()]})`; };

/* ---------------- 상태 (localStorage) ---------------- */
const KEY = 'eduroute.v2';
const DEFAULT = {
  profile: null, consent: null, tags: [], view: 'onboard', month: null, startFeb: true,
  checks: {}, fb: {}, mine: {}, edit: false, uploads: {}, deadlines: null, wide: false
};
let S;
try { S = Object.assign({}, DEFAULT, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { S = {...DEFAULT}; }
if (!S.deadlines) S.deadlines = [];
S.deadlines = S.deadlines.filter(d => d.id !== 'seed1');   // 예전 버전의 예시 마감 정리
// 브라우저에 먼저 저장하고, 로그인했으면 클라우드(Firestore)에도 저장 (cloud.js)
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} if (window.cloudSave) window.cloudSave(); };
// 다른 선생님이 공유한 업무 카드·선배 팁 (cloud.js가 채움)
window.SHARED = window.SHARED || { cards: {}, tips: {} };

/* ---------------- 소속 데이터 ---------------- */
const LEVELS = ['초등학교','중학교','고등학교','특수학교'];
const SIDO = ['서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주'];
const OFFICES = {
  '서울': ['동부','서부','남부','북부','중부','강동송파','강서양천','강남서초','동작관악','성동광진','성북강북'].map(x=>`서울${x}교육지원청`),
  '경기': ['수원','성남','용인','고양','화성오산','부천','안양과천','안산','남양주','의정부','평택','파주'].map(x=>`${x}교육지원청`),
};
// 목록이 없는 시·도는 교육청 이름을 기본으로 보여 주고, 교육지원청은 직접 입력해도 됨
const officesOf = s => OFFICES[s] || (s === '세종' ? ['세종특별자치시교육청'] : [`${s}교육청`]);

/* ---------------- 업무 · 키워드 데이터 ---------------- */
// 기본 일정(org: guide): 학교에서 해마다 돌아가는 일반적인 흐름. 실제 공문이 아니라 출발점으로 쓰는 안내이고,
// 내가 올린 공문(upload)·등록대장(register)·다른 선생님이 공유한 카드가 더해지며 우리 지역 일정으로 바뀜
const T = (id, m, week, title, summary) => ({ id, m, week, title, summary, org: 'guide', tips: [] });

const DUTIES = {
  research: {
    name: '연구·혁신', emoji: '🔬',
    aliases: ['연구','연구부장','연구혁신','연구혁신부장','교육과정','교육과정부장','수업혁신','교무연구','교원학습공동체'],
    related: ['eval'],
    tasks: [
      T('r1', 2, '2~3주', '학교교육과정 편성·운영 계획 수립', '교과별 시수 확정 → 교육과정위원회 심의 → 학교운영위원회 심의'),
      T('r2', 2, '4주', '교원학습공동체 구성', '희망 조사 → 공동체별 주제·리더 선정 → 명단 확정'),
      T('r3', 2, '4주', '학업성적관리규정 개정 검토', '교육청 시행지침 개정 사항 확인 → 학업성적관리위원회 안건 상정'),
      T('r4', 3, '2주', '교원학습공동체 운영계획 제출', '공동체별 계획서 취합 → 내부결재 → 업무관리시스템 제출'),
      T('r5', 3, '2주', '학업성적관리위원회 개최', '교과별 평가계획·반영 비율 심의 → 회의록 작성'),
      T('r6', 3, '3주', '학교자율과제 운영계획 제출', '과제 주제 확정 → 예산 편성안 작성 → 제출'),
      T('r7', 4, '1주', '학부모 공개수업 주간 운영', '교과별 공개 일정표 → 가정통신문 → 참관록 회수'),
      T('r8', 4, '3주', '교육과정 컨설팅 신청', '희망 분야 조사 → 교육지원청 신청'),
      T('r9', 5, '2주', '교원 연수 수요조사 회신', '교내 희망 주제 조사 → 취합 → 회신'),
      T('r10', 6, '3주', '교원학습공동체 중간 점검', '공동체별 운영 현황·예산 집행률 확인'),
      T('r11', 7, '1주', '1학기 교육과정 운영 자체평가', '교사 설문 → 교과협의회 의견 수합 → 결과 정리'),
      T('r12', 8, '3주', '2학기 평가계획 확정', '변경 사항 정리 → 학업성적관리위원회 재심의'),
      T('r13', 9, '2주', '차년도 연구학교 공모 신청', '공모 주제 검토 → 교직원 동의 → 신청서 제출'),
      T('r14', 10, '2주', '수업나눔 행사 참가 신청', '공개 수업자 섭외 → 수업 지도안 제출'),
      T('r15', 11, '1주', '차년도 교육과정 편성 설문', '교사·학생·학부모 설문 → 결과 정리'),
      T('r16', 11, '4주', '교원학습공동체 결과보고서 제출', '공동체별 결과물·사진 정리 → 예산 정산 → 제출'),
      T('r17', 12, '3주', '학교교육과정 평가회', '설문 결과 공유 → 개선안 도출 → 협의록 작성'),
      T('r18', 1, '2주', '차년도 교육과정 편성(안) 작성', '평가회 개선안 반영 → 시수 배정안 초안'),
    ]
  },
  violence: {
    name: '생활·학교폭력', emoji: '🛡️',
    aliases: ['학폭','학교폭력','생활','생활부장','생활지도','인성부장','인성','교권','학생부','학생안전'],
    related: ['counsel'],
    tasks: [
      T('v1', 2, '4주', '학생생활규정 개정 확정', '학생·학부모 의견 수렴 → 학교운영위원회 심의'),
      T('v2', 3, '1주', '학교폭력 전담기구 구성', '위원 위촉 → 업무 분장 → 명단 확정'),
      T('v3', 3, '3주', '학교폭력 예방교육 연간계획 수립', '학기별 예방교육 일정 → 계획 수립 → 제출'),
      T('v4', 4, '2주', '1차 학교폭력 실태조사 안내', '가정통신문 발송 → 학급별 참여율 확인'),
      T('v5', 7, '2주', '학교폭력 예방교육 실적 제출', '1학기 실적 정리 → 입력'),
      T('v6', 9, '3주', '2차 학교폭력 실태조사(표본)', '표본 학년 안내 → 참여 독려'),
      T('v7', 12, '2주', '학교폭력 사안처리 현황 보고', '연간 사안 처리 결과 정리 → 보고'),
    ]
  },
  eval:    { name: '평가·학적', emoji: '📝', aliases: ['평가','성적','학적','교무','교무부장','나이스'], related: ['research'], tasks: [] },
  counsel: { name: '상담·Wee', emoji: '💬', aliases: ['상담','상담부','Wee클래스','위클래스','위기학생','전문상담'], related: ['violence'], tasks: [] },
  info:    { name: '정보·디지털', emoji: '💻', aliases: ['정보','정보부장','정보화','디지털','에듀테크','디지털선도','디벗'], related: [], tasks: [] },
  career:  { name: '진로·진학', emoji: '🧭', aliases: ['진로','진로부장','진로진학','자유학기','진로상담','진학'], related: ['counsel'], tasks: [] },
  pe:      { name: '체육·건강', emoji: '🏃', aliases: ['체육','체육부장','스포츠클럽','학교스포츠','건강체력','팝스'], related: [], tasks: [] },
};
// 사용자 업로드로 생긴 업무 복원
Object.entries(S.uploads).forEach(([k, u]) => { if (!DUTIES[k]) DUTIES[k] = { name: u.name, emoji: '📁', aliases: [u.name], related: [], tasks: [] }; });

// 내가 고친 지도가 없으면: 기본 일정 + 내가 올린 카드 + 다른 선생님이 공유한 카드(같은 업무 이름)
// 내가 올린 공문이나 공유 카드에 같은 업무가 있으면 그 기본 일정 카드는 숨김 (실제 공문 카드로 대체)
const normK = s => String(s || '').replace(/[\s()\[\]·.,\-_]/g, '');
const tasksOf = k => {
  if (S.mine[k]) return S.mine[k];
  const real = [...((S.uploads[k] || {}).tasks || []), ...(window.SHARED.cards[DUTIES[k].name] || [])];
  const covered = t => real.some(r => { const a = normK(r.title), b = normK(t.title); return a && b && (a.includes(b) || b.includes(a)); });
  return [...DUTIES[k].tasks.filter(t => !covered(t)), ...real];
};
const hasData = k => tasksOf(k).length > 0;
const dutyOfWord = w => Object.keys(DUTIES).find(k => DUTIES[k].aliases.some(a => a === w)) ||
                        Object.keys(DUTIES).find(k => DUTIES[k].aliases.some(a => a.includes(w) || (w.length > 1 && w.includes(a))));
const selectedDuties = () => [...new Set(S.tags.map(dutyOfWord).filter(Boolean))];

/* 초성 검색 */
const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const cho = s => [...s].map(c => { const n = c.charCodeAt(0) - 0xAC00; return n >= 0 && n < 11172 ? CHO[Math.floor(n / 588)] : c; }).join('');
const isCho = s => [...s].every(c => CHO.includes(c));
const ALL_KW = [...new Set(Object.values(DUTIES).flatMap(d => d.aliases))];
