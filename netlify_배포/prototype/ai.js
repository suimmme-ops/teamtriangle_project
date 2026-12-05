/* =========================================================
   에듀-루트 — 공문 글자 읽기 · 개인정보 가리기 · AI(Gemini) 호출
   원본 파일은 이 브라우저 안에서만 읽고, AI에는 개인정보를 가린 글자만 보냄
   ========================================================= */

/* ---------- 개인정보 가리기 ---------- */
// 흔한 성씨(한 글자) — 직함 앞뒤의 2~4글자 이름을 찾을 때 오탐을 줄임
const SURNAMES = '김이박최정강조윤장임한오서신권황안송류유전홍고문양손배백허남심노하곽성차주우구민진나지엄채원천방공현함변염여추도소석선설마길연위표명기반왕금옥육인맹제모탁국어은편용예봉경';
const TITLES = '장학사|장학관|교육연구사|연구사|주무관|사무관|서기관|교감|교장|원감|원장|부장|교사|선생님|담임|담당자|담당|기안자|기안|검토자|결재자|팀장|과장|실장|국장|행정실장';
const RE_RRN = /(?<!\d)\d{6}\s?-\s?[1-4]\d{6}(?!\d)/g;
const RE_PHONE = /(?<![\d-])(?:\(?0\d{1,2}\)?[-.\s]?\d{3,4}[-.\s]\d{4}|01[016789][-.\s]?\d{3,4}[-.\s]?\d{4})(?![\d-])/g;
const RE_MAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const RE_NAME_AFTER = new RegExp(`(${TITLES})(\\s*[:：]?\\s*)([${SURNAMES}][가-힣]{1,2})(?![가-힣])`, 'g');
const RE_NAME_BEFORE = new RegExp(`(^|[^가-힣])([${SURNAMES}][가-힣]{1,2})(\\s?)(${TITLES})(?=[님께은는이가을를의에과와도]|[^가-힣]|$)`, 'gm');
// 이름처럼 보이지만 이름이 아닌 흔한 낱말
const NOT_NAME = /^(교육|학교|학생|학부모|업무|공문|문의|연락|전화|기한|기간|이상|이하|이후|이전|이름|각각|관련|해당|소속|부서|지원|운영|계획|결과|보고|제출|정보|전체|전입|전원|전문|전담|우리|우수|모든|다음|이번|위원|대상|신청|신규|주관|주임|주제|협조|안내|요청|공동|공개|공모|기본|기타|기관|연수|연구|연간|명단|지도|지역|진로|진학|진행|성적|조사|조직|구성|강사|인원|인솔|예산|배정|배부|선정|선발|선도|표창|도서|원어민|원격|경우|국어|국가|문서|문항|서식|서류|송부|유의|한국|방법|방과|안전|권장|고등|채점|최종|함께|현황|담당|소규모|노력|장학|임용|하교|추천|차시|담임)/;
const wrapPII = s => '\u0001' + s + '\u0002';
const maskName = n => n[0] + '*'.repeat(n.length - 1);
const maskDigits = s => s.replace(/\d/g, '*');

// 결과: text = 가린 글자(AI에 보낼 것), html = 가린 곳을 <mark class="pii">로 표시한 화면용, n = 가린 개수
function maskPII(src) {
  let n = 0;
  let t = String(src || '')
    .replace(RE_RRN, m => (n++, wrapPII(maskDigits(m))))
    .replace(RE_MAIL, m => (n++, wrapPII('*'.repeat(Math.min(m.indexOf('@'), 6)) + m.slice(m.indexOf('@')))))
    .replace(RE_PHONE, m => (n++, wrapPII(m.slice(0, 2) + maskDigits(m.slice(2)))))
    // 메신저 멘션 @박수임 → @박**
    .replace(/(^|[^\w@.])@([가-힣]{2,4})(?![가-힣])/gm, (m, pre, name) => (n++, pre + '@' + wrapPII(maskName(name))))
    .replace(RE_NAME_AFTER, (m, title, sep, name) => NOT_NAME.test(name) ? m : (n++, title + sep + wrapPII(maskName(name))))
    .replace(RE_NAME_BEFORE, (m, pre, name, sp, title) => NOT_NAME.test(name) ? m : (n++, pre + wrapPII(maskName(name)) + sp + title));
  const html = esc(t).replace(/\u0001([^\u0002]*)\u0002/g, '<mark class="pii">$1</mark>');
  return { text: t.replace(/[\u0001\u0002]/g, ''), html, n };
}

/* ---------- AI 호출 (/api/analyze · Vercel 서버 함수) ---------- */
// 서버가 없거나(내 컴퓨터에서 파일로 열었을 때) 키가 없으면 false → 규칙 기반으로 처리
const AI = { ready: null };
async function aiReady() {
  if (AI.ready !== null) return AI.ready;
  if (!/^https?:/.test(location.protocol)) return (AI.ready = false);
  try { const r = await fetch('/api/analyze', { cache: 'no-store' }); AI.ready = r.ok && !!(await r.json()).ready; }
  catch { AI.ready = false; }
  return AI.ready;
}
async function aiCall(mode, payload, ms = 55000) {
  if (!(await aiReady())) throw Object.assign(new Error('AI 연결 안 됨'), { code: 'off' });
  const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch('/api/analyze', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctl.signal,
      body: JSON.stringify({ mode, today: ymd(TODAY), ...payload }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw Object.assign(new Error(j.error || r.status), { code: j.error || 'fail' });
    return j.data;
  } finally { clearTimeout(tm); }
}
const aiErrText = e => ({ off: 'AI에 연결할 수 없어 규칙으로 분석했어요', quota: 'AI 무료 사용 한도를 넘어 규칙으로 분석했어요. 1분쯤 뒤 다시 해 보세요', key: 'AI 키 설정을 확인해 주세요 · 규칙으로 분석했어요' }[e && e.code] || 'AI 응답이 늦어 규칙으로 분석했어요');

/* ---------- 파일에서 글자 꺼내기 (브라우저 안) ---------- */
const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
let pdfLoading = null;
const loadScript = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
async function pdfLib() {
  if (window.pdfjsLib) return window.pdfjsLib;
  pdfLoading = pdfLoading || loadScript(PDFJS + 'pdf.min.js');
  await pdfLoading;
  window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js';
  return window.pdfjsLib;
}
let DOC_OCR = null;
async function ocrCanvas(canvas) {
  if (!window.Tesseract) throw new Error('OCR 도구를 불러오지 못했어요');
  DOC_OCR = DOC_OCR || await Tesseract.createWorker(['kor', 'eng'], 1);
  const { data } = await DOC_OCR.recognize(canvas);
  return { text: data.text, conf: Math.round(data.confidence) };
}
const fileBuf = f => f.file ? f.file.arrayBuffer() : f.entry.async('arraybuffer');

async function pdfText(buf) {
  const lib = await pdfLib();
  const pdf = await lib.getDocument({ data: buf, cMapUrl: PDFJS + 'cmaps/', cMapPacked: true, standardFontDataUrl: PDFJS + 'standard_fonts/' }).promise;
  const pages = [];
  for (let i = 1; i <= Math.min(pdf.numPages, 30); i++) {
    const tc = await (await pdf.getPage(i)).getTextContent();
    let line = '', lastY = null; const lines = [];
    tc.items.forEach(it => { const y = Math.round(it.transform[5]); if (lastY !== null && Math.abs(y - lastY) > 3) { lines.push(line); line = ''; } line += it.str; lastY = y; });
    lines.push(line);
    // 줄바꿈으로 끊긴 문장 잇기: 앞줄이 문장 끝이 아니고 다음 줄이 새 항목(1. 가. 붙임 등)이 아니면 붙임
    const merged = [];
    lines.map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean).forEach(l => {
      const prev = merged[merged.length - 1];
      if (prev && !/[.:;)」』]$|다$|끝$/.test(prev) && !/^(\d+[.)]|[가-하][.)]|\(\d+\)|붙임|시행|수신|제목|경유|접수|[-○□■•※])/.test(l))
        merged[merged.length - 1] = prev + (/[가-힣]$/.test(prev) && /^[가-힣]/.test(l) ? '' : ' ') + l;
      else merged.push(l);
    });
    pages.push(merged.join('\n'));
  }
  let text = pages.join('\n\n'), ocr = false, conf = null;
  // 스캔한 PDF라 글자가 거의 없으면 앞 3쪽을 그림으로 그려 OCR
  if (text.replace(/\s/g, '').length < 40) {
    const outs = [];
    for (let i = 1; i <= Math.min(pdf.numPages, 3); i++) {
      const pg = await pdf.getPage(i), vp = pg.getViewport({ scale: 2 }), c = document.createElement('canvas');
      c.width = vp.width; c.height = vp.height; await pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
      outs.push(await ocrCanvas(c));
    }
    text = outs.map(o => o.text).join('\n\n'); ocr = true; conf = Math.round(outs.reduce((a, o) => a + o.conf, 0) / (outs.length || 1));
  }
  return { text, ocr, conf };
}
// HWPX·ODT는 속이 ZIP + XML이라 JSZip으로 열어 문단 글자만 모음
async function xmlZipText(buf, files, paraTag) {
  const z = await JSZip.loadAsync(buf);
  const names = Object.keys(z.files).filter(n => files.test(n)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  if (!names.length) throw new Error('본문을 찾지 못했어요');
  const out = [];
  for (const n of names) {
    const doc = new DOMParser().parseFromString(await z.file(n).async('string'), 'application/xml');
    [...doc.getElementsByTagNameNS('*', paraTag)].forEach(p => {
      // 문단 안에 문단이 있는 표는 가장 안쪽 문단만
      if (p.getElementsByTagNameNS('*', paraTag).length) return;
      const s = p.textContent.replace(/\s+/g, ' ').trim(); if (s) out.push(s);
    });
  }
  return { text: out.join('\n'), ocr: false, conf: null };
}
async function imageText(buf, ext) {
  const url = URL.createObjectURL(new Blob([buf], { type: ext === 'PNG' ? 'image/png' : 'image/jpeg' }));
  try { const c = await prepImage(url); const o = await ocrCanvas(c); return { text: o.text, ocr: true, conf: o.conf }; }
  finally { URL.revokeObjectURL(url); }
}
async function extractText(f) {
  const buf = await fileBuf(f);
  if (f.ext === 'PDF') return pdfText(buf);
  if (f.ext === 'HWPX') return xmlZipText(buf, /^Contents[\\/]section\d+\.xml$/i, 'p');
  if (f.ext === 'ODT') return xmlZipText(buf, /^content\.xml$/, 'p');
  if (IMG_EXT.includes(f.ext)) return imageText(buf, f.ext);
  throw new Error('읽을 수 없는 형식이에요');
}

/* ---------- 공문 정보 · 규칙 기반 할 일 찾기 (AI를 못 쓸 때) ---------- */
const WD = '일월화수목금토';
const fmtDue = s => { if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return ''; const d = new Date(s + 'T00:00:00'); return `${d.getMonth() + 1}. ${d.getDate()}.(${WD[d.getDay()]})`; };
const weekOf = s => { const d = new Date(s + 'T00:00:00'); return `${Math.min(4, Math.ceil(d.getDate() / 7))}주`; };
// 공문 끝의 "시행 ○○과-1234 (2026. 3. 3.)"와 공개구분
function docMeta(text) {
  const m = text.match(/시행\s*[:：]?\s*([^\s()]{2,40}?-\s?\d{1,7})\s*\(\s*(20\d\d)\s*[.\-]\s*(\d{1,2})\s*[.\-]\s*(\d{1,2})\s*\.?\s*\)/);
  const lv = text.match(/공개\s*구분\s*[:：]?\s*(비공개|부분\s?공개|공개)/) || text.match(/(비공개|부분공개)\s*\(\s*\d/);
  return {
    docNo: m ? m[1].replace(/\s/g, '') : '',
    date: m ? `${m[2]}.${m[3].padStart(2, '0')}.${m[4].padStart(2, '0')}.` : '',
    year: m ? +m[2] : null,
    lvl: lv ? lv[1].replace(/\s/g, '') : ''
  };
}
// 문장에서 날짜 찾기: 2026. 3. 20. / 2026년 3월 20일 / 3월 20일 / 3. 20.(금)
function datesIn(s, year) {
  const out = [], re = /(20\d\d)\s*[.년]\s*(\d{1,2})\s*[.월]\s*(\d{1,2})\s*[.일]?|(?<![\d.])(\d{1,2})\s*월\s*(\d{1,2})\s*일|(?<![\d.])(\d{1,2})\.\s?(\d{1,2})\.\s?\(\s*[월화수목금토일]\s*\)/g;
  let m;
  while ((m = re.exec(s))) {
    const y = +(m[1] || year), mo = +(m[2] || m[4] || m[6]), d = +(m[3] || m[5] || m[7]);
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) out.push(`${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  }
  return out;
}
function ruleDocTasks(doc) {
  const year = doc.year || TODAY.getFullYear();
  const sents = doc.text.split(/\n+|(?<=다\.)\s+|(?<=바랍니다)\s+/).map(s => s.trim()).filter(s => s.length > 6);
  const isRef = s => /^\s*\d?\.?\s*(관련|참고)\s*[:：]/.test(s) || /(보고|시행)\)?\s*$/.test(s) && !/까지/.test(s);
  const dl = sents.filter(s => /(까지|기한|마감)/.test(s) && !isRef(s) && datesIn(s, year).length);
  const act = sents.filter(s => /(제출|회신|보고|개최|신청|입력|탑재|운영)/.test(s) && !isRef(s) && datesIn(s, year).length);
  const ev = dl[0] || act[0] || '';
  const all = [...new Set(dl.flatMap(s => datesIn(s, year)))];
  const due = ev ? (datesIn(ev, year).find(d => /까지/.test(ev)) || datesIn(ev, year)[0]) : '';
  const title = doc.title.replace(/^20\d\d(학년도|년)?\s*/, '').replace(/\s*\((희망교 대상|해당교|내부결재)\)/, '').replace(/\s*(안내|요청|알림|통보)$/, '').trim();
  const m = due ? +due.slice(5, 7) : (doc.date ? +doc.date.slice(5, 7) : TODAY.getMonth() + 1);
  return [{
    title, m, due, week: due ? weekOf(due) : '2~3주', summary: '', ev,
    warn: !due ? '공문에서 기한을 찾지 못했어요. 달과 마감일을 직접 정해 주세요' : all.length > 1 ? `이 공문엔 기한으로 보이는 날짜가 ${all.length}개 있어요. 마감일이 맞는지 확인해 주세요` : ''
  }];
}
// AI가 돌려준 할 일을 카드 모양으로 정리 (값 검사)
function aiTaskToCard(t) {
  const due = /^\d{4}-\d{2}-\d{2}$/.test(t.due || '') ? t.due : '';
  const m = due ? +due.slice(5, 7) : (+t.month >= 1 && +t.month <= 12 ? +t.month : TODAY.getMonth() + 1);
  return { title: String(t.title || '').slice(0, 60), m, due, week: due ? weekOf(due) : '2~3주', summary: String(t.steps || '').slice(0, 160), ev: String(t.evidence || '').slice(0, 400), warn: String(t.warn || '').slice(0, 120) };
}
