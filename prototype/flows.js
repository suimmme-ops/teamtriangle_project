/* =========================================================
   에듀-루트 — 공문 업로드 · 메시지→캘린더 · 내 마감 · 렌더
   ========================================================= */

/* ================= 3. 공문 업로드 ================= */
// 한 번에 올릴 수 있는 한도 (파일은 이 브라우저 안에서만 읽음)
const LIMIT = { files: 300, totalMB: 500, fileMB: 50 };
const IMG_EXT = ['PNG', 'JPG', 'JPEG'];
let UP = { step: 1, files: [], duty: '', docs: [], sel: 0, showOut: false };
const OK_EXT = ['PDF', 'ODT', 'HWPX', 'HWP', 'PNG', 'JPG', 'JPEG'];
// 업무관리시스템 저장형식 ①: "(문서번호 (본문)) 문서의제목.pdf" — 문서번호로 본문·첨부를 한 공문으로 묶음
const NAME_RE = /^\((.+?-\d+)\s*\((본문|첨부[^)]*)\)\)\s*(.+)$/;
function mkFile(name, extra = {}) {
  const ext = (name.split('.').pop() || '').toUpperCase(), m = name.match(NAME_RE);
  return { name, ext, lvl: '공개', docNo: m ? m[1] : null, kind: m ? (m[2] === '본문' ? '본문' : '첨부') : '본문', ...extra };
}
// 문서등록대장 표를 드래그해 복사했을 때의 모양(탭 구분)을 흉내 낸 예시
const SAMPLE_REGISTER = "\t\t12288\t2026학년도 학교교육과정 편성·운영 계획 제출 요청\t홍길동\t김철수\t2026-02-04\n\t\t12291\t2026년 1차 학교폭력 실태조사 실시 안내\t홍길동\t김철수\t2026-02-06\n\t\t12295\t2026학년도 교원학습공동체 운영계획 제출 안내\t홍길동\t김철수\t2026-02-27\n\t\t12297\t2026 학교스포츠클럽 리그 참가 신청 안내\t홍길동\t김철수\t2026-03-02\n\t\t12301\t2026학년도 학업성적관리위원회 개최 계획(내부결재)\t홍길동\t김철수\t2026-03-05\n\t\t12303\t2026 교육과정 컨설팅 역량강화 연수 신청 안내\t홍길동\t김철수\t2026-03-06\n\t\t12305\t2026 교육정책 홍보 리플릿 배부 알림\t홍길동\t김철수\t2026-03-09\n\t\t12308\t[게시] (잠실초) 2026학년도 국제바칼로레아(IB) 연구학교 2차년도 성과 보고회 안내\t홍길동\t김철수\t2026-03-11\n\t\t12310\t[게시] (서울가재울초) 2026학년도 학교교육력제고 연구팀 카드뉴스 4호 발행\t홍길동\t김철수\t2026-03-12\n\t\t12344\t교원 연수 수요조사 회신 요청\t홍길동\t김철수\t2026-04-30\n\t\t12371\t학교자율과제 중간 점검 자료 제출\t홍길동\t김철수\t2026-06-22\n\t\t12398\t2026 수업나눔 축제 참가 신청 안내(희망교 대상)\t홍길동\t김철수\t2026-09-21\n\t\t12412\t2026 진로체험의 날 운영 계획 제출\t홍길동\t김철수\t2026-09-28\n\t\t12436\t디지털 선도학교 운영 결과 보고 요청(해당교)\t홍길동\t김철수\t2026-11-17";
const cleanTitle = n => n.replace(/\.[^.]+$/, '').replace(NAME_RE, '$3').replace(/^\[게시\]\s*/, '').trim();
// 같은 문서번호의 본문이 있으면 첨부파일은 그 공문에 딸린 파일로 취급
const parentOf = f => f.kind === '첨부' && f.docNo ? UP.files.find(p => p.kind === '본문' && p.docNo === f.docNo) : null;
const attachCount = f => f.docNo ? UP.files.filter(a => a.kind === '첨부' && a.docNo === f.docNo).length : 0;
// 제목에 다른 업무의 키워드만 있고 내 업무(+연관 업무) 키워드는 없으면 다른 업무 공문으로 봄
const myDutyKey = () => Object.keys(DUTIES).find(k => DUTIES[k].name === UP.duty) || dutyOfWord(UP.duty || '');
function otherDuty(t) {
  const k = myDutyKey(); if (!k) return null;
  const mineKeys = [k, ...DUTIES[k].related];
  const hit = kk => DUTIES[kk].aliases.some(a => a.length >= 2 && t.includes(a));
  if (mineKeys.some(hit)) return null;
  return Object.keys(DUTIES).find(kk => !mineKeys.includes(kk) && hit(kk)) || null;
}
// 제목 앞의 문서 구분 말머리 (업무관리시스템 목록을 복사하면 붙어 옴)
const DOC_KIND_RE = /^\s*(?:\[?(?:수신|발신|내부|생산|접수)(?:문서)?\]?|접수|생산)\s+/;
// 문서등록대장 붙여넣기 → [{no, title}] (탭으로 나뉜 표 복사 / 한 줄에 제목만 둘 다 처리)
function parseRegister(text) {
  const seen = new Set(), out = [];
  const DATE_RE = /(20\d\d)[.\-/]\s?(\d{1,2})[.\-/]\s?(\d{1,2})/;
  text.split(/\r?\n/).map(l => l.trim()).filter(Boolean).forEach(line => {
    let no = '', title = '';
    const cells = line.split('\t').map(c => c.trim()).filter(Boolean);
    const dm = line.match(DATE_RE);
    if (cells.length > 1) {
      no = cells.find(c => /^\d{2,7}$/.test(c)) || '';
      // 표 머리행(상태·제목·기안자…)처럼 번호도 날짜도 없는 줄은 건너뜀
      if (!no && !dm) return;
      title = cells.filter(c => !/^[\d\s.:\-/]+$/.test(c) && c.length >= 6).sort((a, b) => b.length - a.length)[0] || '';
    } else {
      const m = line.match(/^(\d{2,7})\s+(.+)$/); [no, title] = m ? [m[1], m[2]] : ['', line];
      title = title.replace(/(\s+[가-힣]{2,4}){1,2}\s+\d{4}[.\-]\d{1,2}[.\-]\d{1,2}.*$/, '');
    }
    title = title.replace(/^게시\s+/, '').replace(DOC_KIND_RE, '').trim();
    if (title.length < 6 || /^(제목|번호|상태|문서번호)/.test(title) || /아이콘|설명$/.test(title) || seen.has(title)) return;
    seen.add(title);
    out.push({ no, title, date: dm ? `${dm[1]}.${dm[2].padStart(2, '0')}.${dm[3].padStart(2, '0')}.` : '', m: dm ? +dm[2] : null, d: dm ? +dm[3] : null });
  });
  return out;
}
// 업로드 중인 업무가 없으면 새 업무로 만들고 key 반환
function ensureDuty() {
  let k = Object.keys(DUTIES).find(k => DUTIES[k].name === UP.duty) || dutyOfWord(UP.duty);
  if (!k) { k = 'u_' + Date.now(); DUTIES[k] = { name: UP.duty, emoji: '', aliases: [UP.duty], related: [], tasks: [] }; ALL_KW.push(UP.duty); }
  return k;
}
const normT = s => s.replace(/\[게시\]/g, '').replace(/[\s()\[\]·.,\-_]/g, '');
const matchShort = title => (UP.short || []).find(s => { const a = normT(s.title), b = normT(title); return a && b && (a.includes(b) || b.includes(a)); });
// 공문 제목 기반 규칙 분류 (먼저 바로 보여 주고, AI가 연결돼 있으면 aiClassify가 한 번 더 판단)
function classify(name) {
  const t = name.replace(/\.(hwpx?|pdf|odt|docx?|txt|jpe?g|png|zip)$/i, '').replace(DOC_KIND_RE, '');
  const mine = (S.profile.school || '').replace(/\s/g, '');
  const sch = (t.match(/\(([^()]{1,15}?(?:초|중|고|학교))\)/) || [])[1];
  const isMine = sch && mine && (mine.includes(sch.replace(/(학교)$/, '')) || sch.includes(mine.replace(/(등학교|학교)$/, '')));
  const act = /(제출|보고|회신|수립|개최|점검|요청|구성|입력|심의)/.test(t);
  if (sch && !isMine) return ['out', `다른 학교(${sch}) 소식 · 우리 학교 처리 업무 아님`];
  if (/^\[?게시\]?/.test(t)) return ['out', '게시 공문 · 처리 요청 없음'];
  const other = otherDuty(t);
  if (other) return ['out', `다른 업무(${DUTIES[other].name}) 공문`];
  if (/(연수|홍보|리플릿|카드뉴스|소식지|배부|알림)/.test(t) && !/(제출|보고|회신|조사)/.test(t)) return ['out', '개인 신청 연수·홍보 등 참고용'];
  if (/(희망교|희망자|해당교|희망 학교|공모)/.test(t)) return ['check', '희망·해당 학교만 처리 · 우리 학교 해당 여부 확인'];
  if (act) return ['in', '제출·보고 등 처리 요청 있음'];
  // 이 업무 담당자가 참석 신청을 챙겨야 하는 설명회·공유회 등 (다른 업무 공문은 위에서 이미 걸러짐)
  if (/(설명회|공유회|성과\s*발표회|협의회|워크숍|박람회|포럼)/.test(t) || /신청\s*(안내|요청)?$/.test(t)) return ['in', '관련 행사 신청 안내 · 참석 신청 챙기기'];
  // 우리 학교가 직접 기안한 계획·실시·결과 문서 = 작년에 실제로 한 일의 기록
  if (/(계획|실시|운영|협의회|위원회|결과|선정|추진|평가회|공개|편성|정산|변경|경정|집행)/.test(t)) return ['in', '업무 기록(계획·실시·결과)'];
  return ['check', '처리 요청이 있는지 확인 필요'];
}
const runClassify = () => {
  UP.files.forEach(f => {
    [f.cls, f.why] = f.ext === 'HWP' ? ['out', '구형 HWP라 읽을 수 없음 · HWPX/PDF로 다시 저장'] : classify(f.name.replace(NAME_RE, '$3'));
    // 등록대장 단계에서 이미 고른 공문이면 그대로 반영
    const m = f.ext !== 'HWP' && matchShort(cleanTitle(f.name));
    if (m) [f.cls, f.why] = ['in', `등록대장에서 고른 공문${m.no ? ` (No. ${m.no})` : ''}`];
    f.use = f.cls !== 'out'; f.fixed = !!m || f.ext === 'HWP'; f.touched = false;
  });
  UP.files.forEach(f => { const p = parentOf(f); if (p) { f.cls = 'attach'; f.use = p.use; f.fixed = true; } });
};
const aiLine = () => UP.aiBusy ? '<p class="ai-note busy">AI가 제목을 한 번 더 확인하는 중…</p>' : UP.aiNote ? `<p class="ai-note">${esc(UP.aiNote)}</p>` : '';
// AI로 제목 다시 분류: rows = [{cls, why, use, touched?}] · titleOf(row) → 제목
// 등록대장에서 이미 고른 공문, 구형 HWP, 사용자가 직접 바꾼 줄은 건드리지 않음
async function aiClassify(rows, titleOf) {
  const target = rows.map((r, i) => ({ r, i })).filter(o => !o.r.touched && !o.r.fixed);
  if (!target.length) return;
  UP.aiBusy = true; render();
  try {
    const k = myDutyKey();
    const scope = k ? [...DUTIES[k].aliases, ...DUTIES[k].related.map(r => DUTIES[r].name)].join(', ') : UP.duty;
    const data = await aiCall('classify', { duty: UP.duty, scope, school: S.profile.school || '', titles: target.map(o => ({ id: String(o.i), title: titleOf(o.r), hint: o.r.cls })) });
    let n = 0;
    (data.items || []).forEach(it => {
      const o = target.find(x => String(x.i) === String(it.id));
      if (!o || o.r.touched || !['in', 'check', 'out'].includes(it.cls)) return;
      o.r.cls = it.cls; o.r.why = `AI · ${String(it.why || '').slice(0, 40)}`; o.r.use = it.cls !== 'out'; n++;
    });
    rows.forEach(a => { if (a.cls === 'attach') { const p = parentOf(a); if (p) a.use = p.use; } });
    UP.aiNote = n ? `AI(Gemini)가 제목 ${n}건을 다시 확인했어요` : '';
  } catch (e) { UP.aiNote = e.code === 'off' ? '' : aiErrText(e).replace('분석했어요', '분류했어요'); }
  UP.aiBusy = false;
  if (S.view === 'upload') render();
}

async function addFiles(list) {
  const before = UP.files.length;
  let dup = 0;
  const push = (nm, extra) => { if (UP.files.some(x => x.name === nm)) { dup++; return; } UP.files.push(mkFile(nm, extra)); };
  for (const f of [...list]) {
    const ext = (f.name.split('.').pop() || '').toUpperCase();
    if (ext === 'ZIP') {
      if (!window.JSZip) { toast('ZIP을 풀려면 인터넷 연결이 필요해요'); continue; }
      try {
        // 윈도우에서 만든 ZIP은 한글 파일명이 CP949인 경우가 많아 자동 판별
        const z = await JSZip.loadAsync(f, { decodeFileName: b => { try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('euc-kr').decode(b); } } });
        Object.values(z.files).forEach(e => {
          const nm = e.name.split('/').pop();
          if (e.dir || !nm || e.name.startsWith('__MACOSX') || nm.startsWith('.')) return;
          if (OK_EXT.includes((nm.split('.').pop() || '').toUpperCase())) push(nm, { from: f.name, entry: e });
        });
      } catch { toast(`${f.name}을(를) 열 수 없어요`); }
    } else if (OK_EXT.includes(ext)) {
      if (f.size > LIMIT.fileMB * 1048576) { toast(`${f.name}은(는) ${LIMIT.fileMB}MB가 넘어 뺐어요`); continue; }
      push(f.name, { file: f });
    }
  }
  if (UP.files.length > LIMIT.files) { UP.files.length = LIMIT.files; toast(`한 번에 ${LIMIT.files}개까지 올릴 수 있어요`); }
  else if (UP.files.length > before || dup) toast(`공문 ${UP.files.length - before}개를 추가했어요${dup ? ` · 이미 올린 ${dup}개는 건너뜀` : ''}`);
  render();
}

function viewUpload() {
  if (!UP.duty) UP.duty = S.tags.length ? (DUTIES[dutyOfWord(S.tags[S.tags.length - 1])]?.name || S.tags[S.tags.length - 1]) : '';
  const steps = ['① 파일 선택', '② 관련 공문 고르기', '③ 글자 읽기', '④ 개인정보 확인', '⑤ AI 분석·수정', '⑥ 확정'];
  const head = `<span class="sticker">공문 올리기</span>
    <h1 style="margin-top:12px;font-size:clamp(28px,4vw,42px)">공문을 올리면 1년 지도가 그려져요</h1>
    <div class="steps">${steps.map((s, i) => `<span class="${i + 1 === UP.step ? 'on' : i + 1 < UP.step ? 'ok' : ''}">${s}</span>`).join('')}</div>`;
  const A = $('#app');

  if (UP.step === 1) {
    const mode = UP.mode || 'list';
    const tabs = `<div class="mode-tabs">
      <button data-mode="list" class="${mode === 'list' ? 'on' : ''}"><b>방법 1 · 등록대장 목록으로 먼저 거르기</b><span>제목만 붙여넣으면 받을 공문을 골라드려요 · 추천</span></button>
      <button data-mode="files" class="${mode === 'files' ? 'on' : ''}"><b>방법 2 · 공문 파일 올리기</b><span>ZIP·PDF·ODT·HWPX·이미지</span></button>
    </div>`;
    const dutyBox = `<div class="field box" style="padding:18px 20px;margin-bottom:18px"><label>어떤 업무의 공문인가요?</label><input class="input" id="duty" value="${esc(UP.duty)}" placeholder="예: 연구·혁신"></div>`;

    if (mode === 'list') {
      const L = UP.list;
      const sel = L ? L.filter(x => x.use) : [];
      const lrow = (x, i) => `<div class="crow ${x.use ? '' : 'off'}"><input type="checkbox" data-luse="${i}" ${x.use ? 'checked' : ''} aria-label="받을 공문에 포함"><span class="regno">${esc(x.no || '-')}</span><div class="grow"><div class="fname">${esc(x.title)}</div><div class="why">${esc(x.why)}</div></div></div>`;
      const grp = c => L.map((x, i) => ({ x, i })).filter(o => o.x.cls === c);
      const allBtn = c => { const g = grp(c); return g.length ? `<button class="btn sm" data-all="${c}">${g.every(o => o.x.use) ? '전체 해제' : '전체 선택'}</button>` : ''; };
      A.innerHTML = head + dutyBox + tabs + (!L ? `
      <div class="box" style="padding:24px">
        <ol class="howlist">
          <li>에듀파인 업무관리 → <b>문서등록대장</b>에서 기간을 정해요 <span class="muted">(예: 작년 3월 ~ 올해 2월)</span></li>
          <li>목록 표를 <b>드래그해서 선택 → 복사(Ctrl+C)</b>해요. 페이지가 여러 개면 페이지마다 복사해서 아래에 <b>이어 붙여도</b> 돼요</li>
          <li>아래 칸에 <b>붙여넣기(Ctrl+V)</b> 하면, 이 업무 담당자가 처리할 공문만 골라 드려요</li>
        </ol>
        <textarea class="input" id="paste" style="min-height:220px;font-size:13px;line-height:1.7" placeholder="12310	[게시] (서울가재울초) 2026학년도 학교교육력제고 연구팀 카드뉴스 4호 발행	홍길동	김철수	2026-03-12
12311	2026학년도 교원학습공동체 운영계획 제출 안내	…">${esc(UP.paste || '')}</textarea>
        <div class="row" style="margin-top:14px"><button class="btn sm" id="samplePaste">예시 목록 붙여넣기</button><span class="muted" style="font-size:12px">제목만 쓰이고, 담당자 이름 등은 저장하지 않아요</span><span class="grow"></span><button class="btn primary" id="parse">제목 분석하기</button></div>
      </div>` : `
      <div class="row" style="align-items:flex-end;margin-bottom:4px">
        <div class="grow"><p style="margin:0"><b>${L.length}건</b>의 제목 중 <b style="color:var(--green)">${sel.length}건</b>만 받으면 돼요.</p>
        <p class="muted" style="margin:4px 0 0;font-size:14px">다른 학교 소식·다른 업무·연수 안내·홍보물은 뺐어요. 체크박스로 바로잡을 수 있어요.</p>${aiLine()}</div>
        <button class="btn sm" id="repaste">다시 붙여넣기</button>
      </div>
      <div class="cgroup"><div class="ghead"><b>받을 공문</b><span class="cnt-pill">${grp('in').length}</span><span class="muted">처리 요청이 있거나 작년에 실제로 한 업무 기록</span><span class="grow"></span>${allBtn('in')}</div>${grp('in').map(o => lrow(o.x, o.i)).join('') || '<div class="crow muted">없음</div>'}</div>
      ${grp('check').length ? `<div class="cgroup review"><div class="ghead"><b>확인이 필요한 공문</b><span class="cnt-pill">${grp('check').length}</span><span class="muted">우리 학교가 해당하는지 확인해 주세요</span><span class="grow"></span>${allBtn('check')}</div>${grp('check').map(o => lrow(o.x, o.i)).join('')}</div>` : ''}
      <div class="cgroup out"><div class="ghead"><b>받지 않아도 되는 공문</b><span class="cnt-pill">${grp('out').length}</span><span class="grow"></span>${UP.showOut ? allBtn('out') : ''}${grp('out').length ? `<button class="btn sm" id="toggleOut">${UP.showOut ? '접기' : '목록 보기'}</button>` : ''}</div>${UP.showOut ? grp('out').map(o => lrow(o.x, o.i)).join('') : ''}</div>
      <h2 style="font-size:22px;margin:36px 0 14px">고른 ${sel.length}건으로 로드맵을 어떻게 만들까요?</h2>
      <div class="paths">
        <div class="box path">
          <span class="ptag">빠르게 · 지금 바로</span>
          <b>제목만으로 로드맵 만들기</b>
          <p>등록일을 기준으로 달에 배치해요. 1년 흐름은 바로 보이지만 <b>마감일·처리 순서는 비어 있고</b>, 카드에 <span class="nb">‘제목 기반’</span> 표시가 붙어요. 나중에 공문을 올리면 그 카드가 자세한 카드로 바뀌어요.</p>
          ${sel.some(x => !x.m) ? `<p class="warn" style="margin:0">등록일이 없는 ${sel.filter(x => !x.m).length}건은 달을 정할 수 없어 빠져요</p>` : ''}
          <button class="btn primary" id="quick" ${sel.some(x => x.m) ? '' : 'disabled'}>제목만으로 바로 만들기</button>
        </div>
        <div class="box path">
          <span class="ptag" style="background:var(--gold-l);color:#8a6a2f">자세히 · 공문 내려받기 필요</span>
          <b>공문 파일까지 올려서 분석하기</b>
          <p>에듀파인 문서등록대장에서 이 ${sel.length}건만 체크해 ZIP으로 받아 올려요. 50건씩이라 <b>ZIP ${Math.max(1, Math.ceil(sel.length / 50))}개</b>면 돼요. 저장 옵션은 <b>본문 + 첨부파일</b>, 저장형식은 <b class="nb">(문서번호 (본문)) 문서의제목</b>. <b>마감일·처리 순서·근거 문장</b>까지 채워져요.</p>
          <details><summary class="muted" style="cursor:pointer;font-size:13px">받을 등록번호 ${sel.length}건 보기</summary><div class="regnos">${sel.map(x => esc(x.no || '-')).join(', ')}</div></details>
          <div class="row"><button class="btn sm" id="copyNos">등록번호 복사</button><span class="grow"></span><button class="btn" id="goFiles" ${sel.length ? '' : 'disabled'}>받은 파일 올리러 가기</button></div>
        </div>
      </div>`);
      $('#duty').oninput = e => UP.duty = e.target.value;
      $$('[data-mode]').forEach(b => b.onclick = () => { UP.mode = b.dataset.mode; render(); });
      $('#samplePaste')?.addEventListener('click', () => { UP.paste = SAMPLE_REGISTER; render(); });
      $('#paste')?.addEventListener('input', e => UP.paste = e.target.value);
      $('#parse')?.addEventListener('click', () => {
        if (!UP.duty.trim()) return toast('어떤 업무의 공문인지 먼저 적어주세요');
        const rows = parseRegister($('#paste').value);
        if (!rows.length) return toast('공문 제목을 찾지 못했어요. 목록을 다시 복사해 주세요');
        UP.list = rows.map(r => { const [cls, why] = classify(r.title); return { ...r, cls, why, use: cls !== 'out' }; });
        UP.showOut = false; UP.aiNote = ''; render(); toast(`제목 ${rows.length}건을 분석했어요`);
        aiClassify(UP.list, x => x.title);
      });
      $('#repaste')?.addEventListener('click', () => { UP.list = null; render(); });
      $('#toggleOut')?.addEventListener('click', () => { UP.showOut = !UP.showOut; render(); });
      $$('[data-luse]').forEach(c => c.onchange = () => { Object.assign(UP.list[+c.dataset.luse], { use: c.checked, touched: true }); render(); });
      $$('[data-all]').forEach(b => b.onclick = () => { const g = grp(b.dataset.all), on = !g.every(o => o.x.use); g.forEach(o => Object.assign(o.x, { use: on, touched: true })); render(); });
      $('#quick')?.addEventListener('click', () => {
        const k = ensureDuty();
        const tasks = sel.filter(x => x.m).map(x => ({
          id: 'q' + Math.random().toString(36).slice(2, 8), m: x.m, week: `${Math.min(4, Math.ceil(x.d / 7))}주`,
          title: x.title.replace(/^\[게시\]\s*/, ''), summary: '제목만으로 만든 카드예요. 공문을 올리면 마감일과 처리 순서가 채워져요.',
          org: 'register', no: x.no || '-', date: x.date, evidence: x.title, tips: [], quick: true
        }));
        const prev = ((S.uploads[k] || {}).tasks || []).filter(t => !tasks.some(n => n.title === t.title));
        S.uploads[k] = { name: DUTIES[k].name, tasks: [...prev, ...tasks] };
        delete S.mine[k];
        if (!S.tags.some(t => dutyOfWord(t) === k)) S.tags.push(DUTIES[k].aliases[0]);
        S.month = null; S.edit = false;
        UP = { step: 1, files: [], duty: '', docs: [], sel: 0, showOut: false };
        save(); go('roadmap'); toast(`제목 ${tasks.length}건으로 로드맵을 만들었어요`);
      });
      $('#copyNos')?.addEventListener('click', async () => {
        const txt = sel.map(x => `${x.no}\t${x.title}`).join('\n');
        try { await navigator.clipboard.writeText(txt); toast(`등록번호와 제목 ${sel.length}건을 복사했어요`); } catch { toast('복사하지 못했어요. 목록을 직접 드래그해 복사해 주세요'); }
      });
      $('#goFiles')?.addEventListener('click', () => { UP.short = sel.map(x => ({ no: x.no, title: x.title })); UP.mode = 'files'; render(); window.scrollTo({ top: 0 }); });
      return;
    }

    // 방법 2 · 파일 올리기
    const zips = new Set(UP.files.filter(f => f.from).map(f => f.from));
    const short = UP.short || [];
    const got = short.filter(s => UP.files.some(f => f.kind === '본문' && matchShort(cleanTitle(f.name)) === s));
    const missing = short.filter(s => !got.includes(s));
    A.innerHTML = head + dutyBox + tabs + `
    ${short.length ? `<div class="box shortbox">
      <div class="row"><b>등록대장에서 고른 공문 ${short.length}건 중 <span style="color:var(--green)">${got.length}건</span> 올라왔어요</b><span class="grow"></span><button class="btn sm" id="backList">목록 다시 보기</button></div>
      <div class="progress" style="margin:12px 0 4px"><i style="width:${Math.round(got.length / short.length * 100)}%"></i></div>
      ${missing.length ? `<details><summary class="muted">아직 안 올라온 공문 ${missing.length}건</summary><ul>${missing.map(s => `<li><span class="regno">${esc(s.no || '-')}</span>${esc(s.title)}</li>`).join('')}</ul></details>` : '<p class="muted" style="margin:6px 0 0;font-size:13px">고른 공문이 모두 올라왔어요.</p>'}
    </div>` : ''}
    <label class="drop" id="drop">
      <h2>공문 파일이나 ZIP 묶음을 끌어다 놓으세요</h2>
      <p>50건씩 받은 <b>ZIP 여러 개를 한꺼번에</b> 끌어다 놓아도 돼요. 나눠서 여러 번 올려도 계속 쌓이고, 같은 파일은 한 번만 들어가요</p>
      <div class="exts">${['ZIP', 'PDF', 'ODT', 'HWPX', 'PNG', 'JPG', 'JPEG'].map(e => `<span class="tag">${e}</span>`).join('')}</div>
      <p class="muted" style="font-size:12px;margin-top:10px">한 번에 최대 ${LIMIT.files}개 · 합계 ${LIMIT.totalMB}MB · 파일당 ${LIMIT.fileMB}MB</p>
      <input type="file" id="fi" multiple accept=".zip,.pdf,.odt,.hwpx,.hwp,.png,.jpg,.jpeg" hidden>
    </label>
    <p class="muted" style="text-align:center;font-size:13px;margin:12px 0 0">파일은 <b>이 컴퓨터의 브라우저 안에서만</b> 읽어요. 서버에 올리지 않아요.</p>
    ${UP.files.length ? `
    <div class="box" style="margin-top:22px;padding:6px 0">
      <div class="row" style="padding:12px 20px"><b>올린 파일 ${UP.files.length}개</b>${zips.size ? `<span class="muted" style="font-size:13px">ZIP ${zips.size}개에서 풀린 파일 포함</span>` : ''}<span class="grow"></span><button class="btn sm" id="clear">모두 지우기</button></div>
      <div class="flist">${UP.files.map((f, i) => `<div class="frow"><span class="ext">${esc(f.ext)}</span><span class="grow fname">${f.kind === '첨부' ? '<span class="tag" style="margin-right:6px">첨부</span>' : ''}${esc(f.name)}${f.from ? `<small class="muted"> · ${esc(f.from)}</small>` : ''}</span><button class="xbtn" data-rmf="${i}" aria-label="삭제">✕</button></div>`).join('')}</div>
    </div>
    <div class="row" style="margin-top:18px"><span class="muted" style="font-size:13px">다음 단계에서 제목으로 관련 공문을 골라요</span><span class="grow"></span><button class="btn primary" id="go2">다음 · 관련 공문 고르기</button></div>` : ''}`;
    const drop = $('#drop'), fi = $('#fi');
    fi.onchange = () => addFiles(fi.files);
    ['dragenter', 'dragover'].forEach(e => drop.addEventListener(e, ev => { ev.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(e => drop.addEventListener(e, ev => { ev.preventDefault(); drop.classList.remove('over'); }));
    drop.addEventListener('drop', ev => addFiles(ev.dataTransfer.files));
    $('#duty').oninput = e => UP.duty = e.target.value;
    $$('[data-mode]').forEach(b => b.onclick = () => { UP.mode = b.dataset.mode; render(); });
    $('#backList')?.addEventListener('click', () => { UP.mode = 'list'; render(); });
    $('#clear')?.addEventListener('click', () => { UP.files = []; render(); });
    $$('[data-rmf]').forEach(b => b.onclick = () => { UP.files.splice(+b.dataset.rmf, 1); render(); });
    $('#go2')?.addEventListener('click', () => {
      if (!UP.duty.trim()) return toast('어떤 업무의 공문인지 적어주세요');
      runClassify(); UP.showOut = false; UP.aiNote = ''; UP.step = 2; render();
      aiClassify(UP.files, f => cleanTitle(f.name));
    });
  }

  if (UP.step === 2) {
    const grp = c => UP.files.map((f, i) => ({ ...f, i })).filter(f => f.cls === c);
    const used = UP.files.filter(f => f.use && f.cls !== 'attach').length;
    const row = f => `
      <div class="crow ${f.use ? '' : 'off'}">
        <input type="checkbox" data-use="${f.i}" ${f.use ? 'checked' : ''} ${f.ext === 'HWP' ? 'disabled' : ''} aria-label="분석에 포함">
        <div class="grow"><div class="fname">${esc(cleanTitle(f.name))}${attachCount(f) ? ` <span class="tag">첨부 ${attachCount(f)}</span>` : ''}</div><div class="why">${esc(f.why)}</div></div>
        ${f.use ? `<span class="lvl" title="공문에 찍힌 공개구분">${['공개', '부분공개', '비공개'].map(v => `<button data-lvl="${f.i}" data-v="${v}" class="${f.lvl === v ? 'on' : ''}">${v}</button>`).join('')}</span>` : ''}
      </div>`;
    const ins = grp('in'), chk = grp('check'), outs = grp('out');
    const allF = g => g.length ? `<button class="btn sm" data-fall="${g[0].cls}">${g.every(f => f.use) ? '전체 해제' : '전체 선택'}</button>` : '';
    A.innerHTML = head + `
    <div class="row" style="align-items:flex-start;gap:20px">
      <div class="grow" style="min-width:300px">
        <p style="margin:0 0 6px">공문 <b>${UP.files.filter(f => f.cls !== 'attach').length}건</b>의 제목을 보고 <b>이 업무 담당자가 처리해야 할 공문</b>을 골랐어요.</p>
        <p class="muted" style="margin:0;font-size:14px">다른 학교 소식, 개인 신청 연수, 홍보물처럼 처리할 일이 없는 공문은 뺐어요. 잘못 분류된 건 체크박스로 바로잡아 주세요.</p>${aiLine()}
      </div>
      ${S.profile.school ? `<span class="tag">우리 학교 · ${esc(S.profile.school)}</span>` : `<div class="field" style="min-width:240px"><label>우리 학교 이름 (다른 학교 공문 구분용)</label><input class="input" id="school" placeholder="예: 한빛중학교"></div>`}
    </div>

    <div class="cgroup"><div class="ghead"><b>반영할 공문</b><span class="cnt-pill">${ins.length}</span><span class="muted">제출·보고·개최 등 처리 요청이 있는 공문</span><span class="grow"></span>${allF(ins)}</div>${ins.map(row).join('') || '<div class="crow muted">없음</div>'}</div>
    ${chk.length ? `<div class="cgroup review"><div class="ghead"><b>확인이 필요한 공문</b><span class="cnt-pill">${chk.length}</span><span class="muted">희망·해당 학교만 처리하는 공문이에요. 우리 학교에 해당하지 않으면 체크를 풀어주세요</span><span class="grow"></span>${allF(chk)}</div>${chk.map(row).join('')}</div>` : ''}
    <div class="cgroup out"><div class="ghead"><b>자동 제외</b><span class="cnt-pill">${outs.length}</span><span class="muted">처리할 일이 없는 공문</span><span class="grow"></span>${UP.showOut ? allF(outs.filter(f => f.ext !== 'HWP')) : ''}${outs.length ? `<button class="btn sm" id="toggleOut">${UP.showOut ? '접기' : '목록 보기'}</button>` : ''}</div>${UP.showOut ? outs.map(row).join('') : ''}</div>

    <div class="legend">
      <b>공개구분은 왜 고르나요?</b>
      <p><b>공개</b> 공문으로 만든 업무 카드는 이름·학교 없이 <b>내년에 같은 업무를 맡을 다른 선생님에게도</b> 보여요. <b>부분공개·비공개</b> 공문은 <b>내 로드맵에만</b> 쓰이고 다른 사람에게 보이지 않아요. 공문 오른쪽 위나 맨 아래에 찍힌 공개구분 그대로 고르면 돼요.${S.consent.share ? '' : ' (지금은 공유 동의를 하지 않아 모두 나만 봐요)'}</p>
    </div>
    <div class="row" style="margin-top:18px"><button class="btn" id="back">← 이전</button><span class="grow"></span><button class="btn primary" id="go3" ${used ? '' : 'disabled'}>선택한 ${used}건 분석하기</button></div>`;
    $$('[data-fall]').forEach(b => b.onclick = () => { const g = grp(b.dataset.fall).filter(f => f.ext !== 'HWP'), on = !g.every(f => f.use); g.forEach(f => { Object.assign(UP.files[f.i], { use: on, touched: true }); UP.files.forEach(a => { if (parentOf(a) === UP.files[f.i]) a.use = on; }); }); render(); });
    $$('[data-use]').forEach(c => c.onchange = () => { const f = UP.files[+c.dataset.use]; f.use = c.checked; f.touched = true; UP.files.forEach(a => { if (parentOf(a) === f) a.use = f.use; }); render(); });
    $$('[data-lvl]').forEach(b => b.onclick = () => { UP.files[+b.dataset.lvl].lvl = b.dataset.v; render(); });
    $('#toggleOut')?.addEventListener('click', () => { UP.showOut = !UP.showOut; render(); });
    $('#school')?.addEventListener('change', e => { S.profile.school = e.target.value.trim(); save(); runClassify(); render(); toast('우리 학교 이름을 저장하고 다시 분류했어요'); });
    $('#back').onclick = () => { UP.step = 1; render(); };
    $('#go3').onclick = () => { UP.step = 3; render(); };
  }

  if (UP.step === 3) {
    const list = UP.files.filter(f => f.use && f.cls !== 'attach' && f.ext !== 'HWP');
    UP.rd = UP.rd && UP.rd.length === list.length ? UP.rd : list.map(() => '기다리는 중');
    A.innerHTML = head + `
    <p>공문 <b>${list.length}건</b>의 글자를 <b>이 브라우저 안에서</b> 읽고, 이름·전화번호·이메일·주민번호를 가리고 있어요.</p>
    <div class="box" style="padding:6px 0"><div class="flist">${list.map((f, i) => `<div class="frow" id="rd${i}"><span class="ext">${esc(f.ext)}</span><span class="grow fname">${esc(cleanTitle(f.name))}</span><span class="rd-st muted">${esc(UP.rd[i])}</span></div>`).join('')}</div></div>
    <p class="muted" style="font-size:13px">스캔한 PDF나 이미지는 글자 인식(OCR)을 하느라 한 건에 10초쯤 걸려요. 처음 한 번은 한국어 데이터(약 10MB)를 내려받아요.</p>
    <div class="row" style="margin-top:18px"><button class="btn" id="back">← 이전</button></div>`;
    $('#back').onclick = () => { UP.readRun = (UP.readRun || 0) + 1; UP.reading = false; UP.rd = null; UP.step = 2; render(); };
    readDocs(list);
  }

  if (UP.step === 4) {
    const nP = UP.docs.reduce((a, d) => a + d.nPii, 0);
    A.innerHTML = head + `
    <p>읽은 글자와 자동으로 가린 개인정보 <b>${nP}곳</b>이에요. <b>진한 칸</b>이 가려진 부분이에요. 빠진 곳은 글자를 드래그한 뒤 <b>‘선택 영역 가리기’</b>를 눌러 주세요.</p>
    <p class="muted" style="font-size:14px;margin-top:0">다음 단계에서 <b>가려진 글자만</b> AI(Gemini)에 보내 할 일과 마감일을 찾아요. 원본 파일은 보내지 않아요.</p>
    ${UP.docs.map((d, i) => `<div class="box" style="padding:16px 18px;margin:14px 0">
      <div class="row" style="margin-bottom:10px"><span class="ext">${esc(d.ext)}</span><b class="grow">${esc(d.title)}</b>
        ${d.ocr ? `<span class="tag" style="background:var(--gold-l);color:#8a6a2f">이미지 글자 인식${d.conf != null ? ` · 정확도 약 ${d.conf}%` : ''}</span>` : ''}
        ${d.lvlAuto ? `<span class="tag">공개구분 · ${esc(d.lvl)}</span>` : ''}
        <button class="btn sm" data-mask="${i}" ${d.text ? '' : 'disabled'}>선택 영역 가리기</button></div>
      ${d.text ? `<div class="doctext" contenteditable="true" data-doctext="${i}" style="max-height:240px">${d.html}</div>` : `<div class="warn">${esc(d.err || '글자를 찾지 못했어요')} · 이 공문은 제목으로만 카드를 만들어요</div>`}</div>`).join('')}
    <div class="row"><button class="btn" id="back">← 이전</button><span class="grow"></span><button class="btn primary" id="go5">확인 완료 · 할 일 찾기</button></div>`;
    $$('[data-mask]').forEach(b => b.onmousedown = e => {
      e.preventDefault();
      const s = window.getSelection(); if (!s.rangeCount || s.isCollapsed) return toast('가릴 글자를 먼저 드래그해 주세요');
      const r = s.getRangeAt(0); const mk = document.createElement('mark'); mk.className = 'pii'; mk.textContent = '*'.repeat(Math.min(r.toString().length, 8));
      r.deleteContents(); r.insertNode(mk); s.removeAllRanges(); toast('가렸어요');
    });
    $('#back').onclick = () => { UP.rd = null; UP.step = 2; render(); };
    $('#go5').onclick = async () => {
      $$('[data-doctext]').forEach(el => { const d = UP.docs[+el.dataset.doctext]; d.html = el.innerHTML; d.text = el.innerText; });
      const b = $('#go5'); b.disabled = true; b.textContent = (await aiReady()) ? 'AI가 공문을 읽는 중… (공문이 많으면 1분쯤 걸려요)' : '할 일을 찾는 중…';
      await analyzeDocs();
      if (S.view === 'upload' && UP.step === 4) { UP.step = 5; render(); }
    };
  }

  if (UP.step === 5) {
    const d0 = UP.docs[UP.sel] || UP.docs[0];
    const nCards = UP.docs.reduce((a, d) => a + d.cards.length, 0);
    const card = (c, di, ci) => `
      <div class="box xcard" data-x="${di}|${ci}">
        <button class="tool del res-x" data-cdel="${di}|${ci}" title="이 카드 빼기" aria-label="이 카드 빼기">✕</button>
        <label class="flabel">업무명 <span>로드맵 카드 제목</span></label>
        <input class="input" data-f="title" value="${esc(c.title)}" placeholder="예: 운영계획 제출">
        <div class="grid2">
          <div><label class="flabel">로드맵에 놓일 달 <span>1년 지도의 위치</span></label>
            <select class="input" data-f="m">${[...Array(12)].map((_, i) => `<option value="${i + 1}" ${c.m === i + 1 ? 'selected' : ''}>${i + 1}월</option>`).join('')}</select></div>
          <div><label class="flabel">마감일 <span>공문에 적힌 기한</span></label>
            <input type="date" class="input" data-f="due" value="${c.due || ''}"></div>
        </div>
        <label class="flabel">처리 순서 <span>이 업무를 하는 단계</span></label>
        <input class="input" data-f="summary" value="${esc(c.summary)}" placeholder="예: 계획서 작성 → 내부결재 → 업무관리시스템 제출">
        ${c.ev ? `<div class="ev-line"><b>근거</b> ${esc(c.ev)}</div>` : ''}
        ${c.warn ? `<div class="warn">${esc(c.warn)}</div>` : ''}
      </div>`;
    A.innerHTML = head + `
    <p style="margin-bottom:4px">왼쪽은 읽은 공문, 오른쪽은 ${UP.docs.some(d => d.via === 'ai') ? 'AI가' : '규칙으로'} 찾은 할 일 카드예요. 카드를 누르면 근거 문장이 왼쪽에 표시돼요.</p>
    <p class="muted" style="margin:0;font-size:14px"><b>참고용 날짜를 마감일로 착각</b>하지 않았는지 꼭 확인해 주세요.</p>
    ${UP.anaErr ? `<p class="ai-note warn-note">${esc(UP.anaErr)}</p>` : ''}
    <div class="split" style="margin-top:18px">
      <div style="position:sticky;top:90px">
        <div class="row" style="margin-bottom:8px;gap:6px">${UP.docs.map((d, i) => `<span class="chip ${UP.sel === i ? 'on' : ''}" data-tab="${i}">${i + 1}. ${esc(d.short)}</span>`).join('')}</div>
        <div class="doctext" id="orig">${d0.text ? d0.html : esc(d0.err || '글자를 읽지 못한 공문이에요')}</div>
      </div>
      <div>${UP.docs.map((d, di) => `
        <div class="doc-group">
          <div class="row" style="gap:6px;margin:6px 0 8px"><b style="font-size:15px">${di + 1}. ${esc(d.short)}</b><span class="tag">${d.via === 'ai' ? 'AI 분석' : '규칙 분석'}</span><span class="tag" style="background:${d.lvl === '공개' ? 'var(--mint-2)' : 'var(--coral)'}">${esc(d.lvl)}</span><span class="grow"></span><button class="btn sm" data-addc="${di}">＋ 카드</button></div>
          ${d.cards.length ? d.cards.map((c, ci) => card(c, di, ci)).join('') : '<div class="box muted" style="padding:14px;margin-bottom:14px;font-size:14px">이 공문에서는 처리할 일을 찾지 못했어요. 필요하면 ＋ 카드로 추가하세요</div>'}
        </div>`).join('')}</div>
    </div>
    <div class="row" style="margin-top:18px"><button class="btn" id="back">← 이전</button><span class="grow"></span><button class="btn primary" id="go6" ${nCards ? '' : 'disabled'}>로드맵 확정</button></div>`;
    const flash = ci => { const mk = $(`#orig mark.ev[data-ev="${ci}"]`) || $('#orig mark.ev'); if (!mk) return; mk.scrollIntoView({ block: 'center', behavior: 'smooth' }); mk.classList.add('flash'); setTimeout(() => mk.classList.remove('flash'), 900); };
    $$('[data-tab]').forEach(b => b.onclick = () => { UP.sel = +b.dataset.tab; render(); });
    $$('[data-x]').forEach(el => {
      const [di, ci] = el.dataset.x.split('|').map(Number), c = UP.docs[di].cards[ci];
      el.onclick = e => {
        if (e.target.closest('input,select,button')) return;
        if (UP.sel !== di) { UP.sel = di; render(); $(`[data-x="${di}|${ci}"]`)?.classList.add('sel'); setTimeout(() => flash(ci), 50); return; }
        $$('.xcard').forEach(x => x.classList.toggle('sel', x === el)); flash(ci);
      };
      $$('[data-f]', el).forEach(inp => inp.onchange = () => {
        const f = inp.dataset.f;
        if (f === 'm') c.m = +inp.value;
        else if (f === 'due') { c.due = inp.value; if (c.due) { c.m = +c.due.slice(5, 7); c.week = weekOf(c.due); } render(); }
        else c[f] = inp.value;
      });
    });
    $$('[data-cdel]').forEach(b => b.onclick = () => {
      const [di, ci] = b.dataset.cdel.split('|').map(Number), d = UP.docs[di], c = d.cards[ci];
      d.cards.splice(ci, 1); render(); toast('카드를 뺐어요', () => { d.cards.splice(ci, 0, c); render(); });
    });
    $$('[data-addc]').forEach(b => b.onclick = () => {
      const d = UP.docs[+b.dataset.addc];
      d.cards.push({ title: '', m: TODAY.getMonth() + 1, due: '', week: '2~3주', summary: '', ev: '', warn: '' }); render();
      $(`[data-x="${b.dataset.addc}|${d.cards.length - 1}"] [data-f="title"]`)?.focus();
    });
    $('#back').onclick = () => { UP.step = 4; render(); };
    $('#go6').onclick = () => {
      if (UP.docs.some(d => d.cards.some(c => !c.title.trim()))) return toast('업무명이 비어 있는 카드가 있어요. 채우거나 ✕로 빼주세요');
      UP.step = 6; render();
    };
  }

  if (UP.step === 6) {
    const pub = UP.docs.filter(d => d.lvl === '공개' && d.cards.length), priv = UP.docs.filter(d => d.lvl !== '공개' && d.cards.length);
    const n = UP.docs.reduce((a, d) => a + d.cards.length, 0);
    const skipped = UP.files.filter(f => !f.use && f.cls !== 'attach').length;
    const future = UP.docs.flatMap(d => d.cards).filter(c => c.due && dday(c.due) >= 0);
    const usedAi = UP.docs.some(d => d.via === 'ai');
    if (UP.toDl == null) UP.toDl = true;
    A.innerHTML = head + `
    <div class="box" style="padding:30px;max-width:680px;margin:0 auto">
      <h2>거의 다 됐어요</h2>
      <p>업무 카드 <b>${n}개</b>로 ‘${esc(UP.duty)}’ 로드맵을 만들어요.${skipped ? ` <span class="muted">(처리할 일이 없는 공문 ${skipped}건은 제외)</span>` : ''}</p>
      <div class="sumrow" style="background:var(--mint-2)"><b>다른 선생님과 공유</b><span>공개 공문 ${pub.length}건 → ${!S.consent.share ? '공유 동의를 하지 않아 공유하지 않아요' : window.cloudUser && window.cloudUser() ? `업무 카드 ${pub.reduce((a, d) => a + d.cards.length, 0)}개가 이름·학교명을 지우고 공유돼요` : '로그인하지 않아 공유하지 않아요'}</span></div>
      <div class="sumrow" style="background:var(--gold-l)"><b>나만 보기</b><span>부분공개·비공개 공문 ${priv.length}건 → 내 로드맵에만 쓰여요</span></div>
      <div class="sumrow" style="background:var(--cream)"><b>올린 원본 파일</b><span>원본 파일은 <b>이 컴퓨터의 브라우저 안에서만</b> 읽었고, 어디에도 올리지 않았어요. 창을 닫으면 사라지고 <b>업무 카드와 로드맵만 남아요.</b></span></div>
      ${usedAi ? '<div class="sumrow" style="background:var(--sky,#e8f1fb)"><b>AI 분석</b><span>개인정보를 가린 글자만 Gemini에 보내 할 일과 마감일을 찾았어요.</span></div>' : ''}
      ${future.length ? `<label class="row" style="gap:8px;margin:14px 0 0;font-size:15px;cursor:pointer"><input type="checkbox" id="toDl" ${UP.toDl ? 'checked' : ''}> 앞으로 남은 마감 <b>${future.length}건</b>을 ‘내 마감’에도 넣기</label>` : ''}
      <div class="row" style="margin-top:20px"><button class="btn" id="back">← 이전</button><span class="grow"></span><button class="btn primary" id="confirm">확정하고 지도 보기</button></div>
    </div>`;
    $('#toDl')?.addEventListener('change', e => UP.toDl = e.target.checked);
    $('#back').onclick = () => { UP.step = 5; render(); };
    $('#confirm').onclick = () => {
      const k = ensureDuty();
      const sum = c => [c.summary.trim(), c.due ? `마감 ${fmtDue(c.due)}` : ''].filter(Boolean).join(' · ') || '공문을 확인해 처리해 주세요';
      // 같은 공문으로 만든 ‘제목 기반’ 카드는 자세한 카드로 교체
      const same = t => UP.docs.some(d => { const a = normT(d.title), b = normT(t.title); return a.includes(b) || b.includes(a); });
      const tasks = UP.docs.flatMap(d => d.cards.map(c => ({
        id: 'u' + Math.random().toString(36).slice(2, 8), m: c.m, week: c.week, title: c.title.trim(), summary: sum(c),
        org: 'upload', docNo: d.docNo, date: d.date, evidence: c.ev, tips: []
      })));
      const prev = ((S.uploads[k] || {}).tasks || []).filter(t => !(t.quick && same(t)));
      S.uploads[k] = { name: DUTIES[k].name, tasks: [...prev, ...tasks] };
      // 내가 고친 지도가 있으면 지우지 않고 새 카드를 덧붙임
      if (S.mine[k]) S.mine[k] = [...S.mine[k].filter(t => !(t.quick && same(t))), ...tasks.map(t => ({ ...t }))];
      if (UP.toDl) future.forEach(c => S.deadlines.push({ id: 'd' + Math.random().toString(36).slice(2, 8), title: c.title.trim(), date: c.due, time: '', src: '공문' }));
      if (!S.tags.some(t => dutyOfWord(t) === k)) S.tags.push(DUTIES[k].aliases[0]);
      S.month = tasks[0]?.m || null; S.edit = false;
      const docsNow = UP.docs, nDl = UP.toDl ? future.length : 0;
      UP = { step: 1, files: [], duty: '', docs: [], sel: 0, showOut: false };
      // 공개 공문으로 만든 카드만, 공유에 동의했고 로그인했을 때 다른 선생님과 공유
      const pubCards = S.consent.share ? docsNow.filter(d => d.lvl === '공개').flatMap(d => d.cards.map(c => ({ title: c.title, m: c.m, week: c.week, summary: sum(c), docNo: d.docNo, date: d.date, evidence: c.ev }))) : [];
      save(); go('roadmap'); toast(`로드맵을 만들었어요${nDl ? ` · 마감 ${nDl}건은 ‘내 마감’에도 넣었어요` : ''}`);
      if (pubCards.length && window.cloudShareCards && window.cloudUser && window.cloudUser()) window.cloudShareCards(DUTIES[k].name, pubCards).then(n => n && toast(`공개 공문 카드 ${n}개를 다음 담당자들과 공유했어요`));
    };
  }
}

// ③ 고른 공문의 글자를 차례로 읽고 개인정보를 가림 (첨부파일 글자도 앞부분만 덧붙임 · 기한이 붙임에 적힌 공문이 있어서)
async function readDocs(list) {
  if (UP.reading) return;
  const run = UP.readRun = (UP.readRun || 0) + 1;
  UP.reading = true; UP.rd = list.map(() => '기다리는 중');
  const paint = i => { const el = $(`#rd${i} .rd-st`); if (el) el.textContent = UP.rd[i]; };
  const docs = [];
  for (let i = 0; i < list.length; i++) {
    if (run !== UP.readRun) return;
    const f = list[i]; UP.rd[i] = '읽는 중…'; paint(i);
    let r = { text: '' }, err = '';
    try { r = await extractText(f); } catch (e) { console.error(e); err = e.message || '읽지 못했어요'; }
    let body = (r.text || '').trim();
    for (const a of UP.files.filter(a => a.cls === 'attach' && a.use && parentOf(a) === f && ['PDF', 'HWPX', 'ODT'].includes(a.ext))) {
      try { const t = (await extractText(a)).text.trim(); if (t) body += `\n\n[붙임] ${cleanTitle(a.name)}\n${t.slice(0, 3000)}`; } catch { /* 첨부는 못 읽어도 넘어감 */ }
    }
    if (run !== UP.readRun) return;
    if (!body && !err) err = '글자가 없는 파일이에요';
    const meta = docMeta(body), mk = maskPII(body), title = cleanTitle(f.name);
    docs.push({
      title, short: title.length > 12 ? title.slice(0, 11) + '…' : title, ext: f.ext,
      lvl: meta.lvl || f.lvl, lvlAuto: !!meta.lvl, docNo: meta.docNo || f.docNo || '', date: meta.date, year: meta.year,
      html: mk.html, text: mk.text, nPii: mk.n, ocr: !!r.ocr, conf: r.conf ?? null, err, cards: [], via: ''
    });
    UP.rd[i] = err ? `읽지 못함 · ${err}` : `${body.length.toLocaleString()}자 · 개인정보 ${mk.n}곳 가림`; paint(i);
  }
  UP.docs = docs; UP.sel = 0; UP.reading = false; UP.rd = null;
  if (S.view === 'upload' && UP.step === 3) { UP.step = 4; render(); }
}

// ④→⑤ 가린 글자를 AI에 보내 할 일·마감일 찾기. 6건·4만 자씩 묶어 보내고, 실패하면 규칙으로
async function analyzeDocs() {
  const docs = UP.docs;
  docs.forEach(d => { d.cards = []; d.via = ''; d.html = d.html.replace(/<mark class="ev"[^>]*>([\s\S]*?)<\/mark>/g, '$1'); });
  const batches = []; let cur = [], len = 0;
  docs.filter(d => d.text.trim()).forEach(d => {
    const n = Math.min(d.text.length, 15000);
    if (cur.length && (cur.length >= 6 || len + n > 40000)) { batches.push(cur); cur = []; len = 0; }
    cur.push(d); len += n;
  });
  if (cur.length) batches.push(cur);
  let aiErr = null;
  for (const bt of batches) {
    try {
      const data = await aiCall('docs', { duty: UP.duty, docs: bt.map(d => ({ id: String(docs.indexOf(d)), title: d.title, text: d.text.slice(0, 15000) })) }, 58000);
      (data.docs || []).forEach(x => { const d = docs[+x.id]; if (!d || !bt.includes(d)) return; d.cards = (x.tasks || []).map(aiTaskToCard).filter(c => c.title); d.via = 'ai'; });
    } catch (e) { aiErr = e; if (e.code === 'off' || e.code === 'key') break; }
  }
  docs.forEach(d => { if (!d.via) { d.cards = ruleDocTasks(d); d.via = 'rule'; } });
  UP.anaErr = aiErr ? aiErrText(aiErr) : '';
  docs.forEach(d => d.cards.forEach((c, ci) => { if (c.ev) d.html = markEv(d.html, c.ev, ci); }));
}
// 근거 문장을 원문에서 찾아 형광펜 표시 (AI가 한두 글자 바꿔 옮길 때가 있어 앞부분을 점점 짧게 해서 찾음)
function markEv(html, ev, ci) {
  const e = esc(ev.trim()); if (!e) return html;
  for (const key of [e, e.slice(0, 40), e.slice(0, 25), e.slice(0, 15)]) {
    const at = key.length >= 8 ? html.indexOf(key) : -1;
    if (at >= 0 && !/<[^>]*$/.test(html.slice(0, at))) return html.slice(0, at) + `<mark class="ev" data-ev="${ci}">${key}</mark>` + html.slice(at + key.length);
  }
  return html;
}

/* ================= 4. 메시지 → 캘린더 ================= */
let MSG = { tab: 'text', text: '', imgs: [], result: null, registered: [], noClean: false, edited: false, mapDuty: '' };
const SAMPLE_MSG = `[교감] 연구부장님, 바쁘신데 부탁 하나 드립니다.
1) 2학기 교원학습공동체 운영 실적을 10월 17일까지 업무관리시스템에 탑재해 주세요.
2) 수업공개의 날 참관록 양식 수정본을 이번 주 금요일까지 메신저로 회신 바랍니다.
3) 교육과정 만족도 설문 문항은 다음 주 수요일 부장회의 전까지 준비 부탁드려요.
감사합니다.`;
const MAX_IMGS = 10;

/* ---- 캡처 이미지 글자 읽기 (Tesseract.js · 브라우저 안에서 처리, 이미지는 외부로 보내지 않음) ---- */
let OCR_WORKER = null;
const OCR_STAGE = { 'loading tesseract core': '도구 불러오는 중', 'initializing tesseract': '준비 중', 'loading language traineddata': '한국어 데이터 받는 중', 'initializing api': '준비 중', 'recognizing text': '글자 읽는 중' };

// 여러 장을 받아 목록에 더하고, 아직 안 읽은 것부터 차례로 읽음
function addMsgImages(files) {
  const ok = [...files].filter(f => f && /^image\/(png|jpe?g)$/.test(f.type));
  if (!ok.length) return toast('PNG·JPG 이미지만 읽을 수 있어요');
  if (MSG.imgs.length + ok.length > MAX_IMGS) return toast(`한 번에 ${MAX_IMGS}장까지 읽을 수 있어요`);
  Promise.all(ok.map(f => new Promise(res => { const rd = new FileReader(); rd.onload = () => res(rd.result); rd.readAsDataURL(f); }))).then(srcs => {
    srcs.forEach(src => MSG.imgs.push({ id: 'i' + Math.random().toString(36).slice(2, 8), src, raw: null }));
    MSG.tab = 'img'; MSG.result = null; render(); runOcrQueue();
  });
}
// 작은 글씨를 잘 읽도록 2배로 키우고 흑백·대비 보정
function prepImage(src) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => {
      const k = im.width < 1600 ? 2 : 1, c = document.createElement('canvas');
      c.width = im.width * k; c.height = im.height * k;
      const x = c.getContext('2d'); x.filter = 'grayscale(1) contrast(1.25)'; x.drawImage(im, 0, 0, c.width, c.height);
      res(c);
    };
    im.onerror = rej; im.src = src;
  });
}

// 메신저 잡음 정리: 시간·날짜·읽음 표시·이름만 있는 줄·버튼 글자·기호 줄을 빼고, 줄 끝 시간 표시는 떼어냄
const UI_WORDS = /^(답장|전달|복사|삭제|공감|더보기|저장|저장하기|다운로드|첨부|첨부파일|보내기|전송|검색|닫기|확인|취소|로그인|메뉴|설정|대화|알림|파일|사진|이모티콘|읽음|안읽음|이름|표시|중|Google)$/;
function cleanOcr(t) {
  const raw = t.split('\n').map(l => l.replace(/[|¦]/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean);
  const keep = [], removed = [];
  raw.forEach(l0 => {
    const l = l0.replace(/^\[?(오전|오후)\s*\d{1,2}[:：.]\d{2}\]?\s*/, '').replace(/\s*\[?(오전|오후)\s*\d{1,2}[:：.]\d{2}\]?$/, '')
      .replace(/\s*(안\s?읽음|읽음)\s*\d*$/, '').replace(/^\d{1,3}\s+(?=[가-힣[(])/, '').trim();
    const sig = (l.match(/[가-힣0-9A-Za-z]/g) || []).length;
    const noise = sig < 3 || sig / l.length < 0.5
      || /^\d{4}\s*[.\-년]\s*\d{1,2}\s*[.\-월]\s*\d{1,2}\s*일?\s*(\(?[월화수목금토일]\)?(요일)?)?$/.test(l)
      || /^\d{1,3}$/.test(l)
      || l.split(/\s+/).every(w => UI_WORDS.test(w))
      || /^[가-힣]{2,4}(\s?(선생님|교감|교장|부장|주무관|님))?$/.test(l);
    noise ? removed.push(l0) : keep.push(l);
  });
  return { raw: raw.join('\n'), text: keep.join('\n'), removed };
}
// 이미지 순서대로 읽은 글자를 이어 붙임 (정리본 또는 원문)
function combineMsg() {
  MSG.text = MSG.imgs.filter(i => i.raw != null).map(i => MSG.noClean ? i.raw : i.clean).filter(Boolean).join('\n');
  MSG.edited = false;
}
const ocrConf = () => { const d = MSG.imgs.filter(i => i.conf != null); return d.length ? Math.round(d.reduce((a, i) => a + i.conf, 0) / d.length) : null; };
const ocrRemoved = () => MSG.imgs.reduce((a, i) => a.concat(i.removed || []), []);
const setOcrBar = () => {
  const bar = $('#ocrBar'), lab = $('#ocrMsg'); if (!MSG.ocr) return;
  if (bar) bar.style.width = MSG.ocr.pct + '%';
  if (lab) lab.textContent = `${MSG.ocr.idx}/${MSG.ocr.total}장 · ${MSG.ocr.msg} ${MSG.ocr.pct}%`;
};
async function runOcrQueue() {
  if (MSG.ocr) return;   // 이미 읽는 중이면 그 반복이 새 이미지까지 이어서 읽음
  if (!window.Tesseract) { toast('글자 읽기 도구를 불러오지 못했어요. 인터넷 연결을 확인해 주세요'); return; }
  const run = MSG.ocrRun = (MSG.ocrRun || 0) + 1;
  MSG.ocr = { pct: 0, msg: '준비 중', idx: 1, total: MSG.imgs.length }; render();
  try {
    if (!OCR_WORKER) OCR_WORKER = await Tesseract.createWorker(['kor', 'eng'], 1, {
      logger: m => { if (!MSG.ocr) return; Object.assign(MSG.ocr, { pct: Math.round((m.progress || 0) * 100), msg: OCR_STAGE[m.status] || '처리 중' }); setOcrBar(); }
    });
    let todo;
    while ((todo = MSG.imgs.filter(i => i.raw == null)).length) {
      if (run !== MSG.ocrRun) return;
      const im = todo[0];
      Object.assign(MSG.ocr, { pct: 0, msg: '글자 읽는 중', idx: MSG.imgs.indexOf(im) + 1, total: MSG.imgs.length }); setOcrBar();
      const { data } = await OCR_WORKER.recognize(await prepImage(im.src));
      if (run !== MSG.ocrRun) return;   // 그 사이 이미지를 모두 지웠으면 버림
      const c = cleanOcr(data.text);
      Object.assign(im, { raw: c.raw, clean: c.text, removed: c.removed, conf: Math.round(data.confidence) });
    }
    combineMsg();
    toast(MSG.text ? `이미지 ${MSG.imgs.length}장에서 글자를 읽었어요. 틀린 곳이 있으면 고쳐주세요` : '읽을 수 있는 글자가 없어요');
  } catch (e) {
    if (run !== MSG.ocrRun) return;
    console.error(e);
    MSG.imgs.forEach(i => { if (i.raw == null) Object.assign(i, { raw: '', clean: '', removed: [], conf: null }); });
    combineMsg(); toast('글자를 읽지 못했어요. ‘텍스트 붙여넣기’를 이용해 주세요');
  }
  MSG.ocr = null; if (S.view === 'message') render();
}
// 메시지 화면에서 Ctrl+V로 캡처 이미지 붙여넣기 (여러 장이면 추가)
document.addEventListener('paste', e => {
  if (S.view !== 'message') return;
  const files = [...(e.clipboardData?.items || [])].filter(i => i.type.startsWith('image/')).map(i => i.getAsFile());
  if (!files.length) return;
  e.preventDefault(); addMsgImages(files);
});

// 규칙 기반 추출 (AI에 연결할 수 없을 때 쓰는 예비 분석)
//  - 동사가 있는 요청 문장, 또는 날짜가 적힌 줄(목록 · "항목 : 날짜")을 할 일로 봄
//  - 날짜: 12월 2일 · 12/2 · 11.28. · 12. 2.(수) · 오늘/내일/모레 · 이번 주 금요일
//  - 시간: 저녁 6시 · 오후 3시 30분 · 14:00 · 저녁(→18시)
function parseMessage(text) {
  const mk = (mo, d) => { const y = TODAY.getFullYear(); let dt = new Date(y, mo - 1, d); if (dt < addDays(-60)) dt = new Date(y + 1, mo - 1, d); return dt; };
  const DATE_RE = /(\d{1,2})\s*월\s*(\d{1,2})\s*일|(?<![\d.])(\d{1,2})\s*[./]\s*(\d{1,2})(?![\d])\.?/;
  const findDate = s => {
    const m = s.match(DATE_RE);
    if (m) { const mo = +(m[1] || m[3]), d = +(m[2] || m[4]); if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) return [mk(mo, d), 'high']; }
    if (/오늘/.test(s)) return [addDays(0), 'high'];
    if (/내일/.test(s)) return [addDays(1), 'high'];
    if (/모레/.test(s)) return [addDays(2), 'high'];
    const w = s.match(/(이번\s*주|금주|다음\s*주|차주)\s*([월화수목금토일])요일/);
    if (w) {
      const tgt = ('월화수목금토일').indexOf(w[2]); const base = /다음|차주/.test(w[1]) ? 7 : 0;
      const mon = (TODAY.getDay() + 6) % 7; return [addDays(base - mon + tgt), 'mid'];
    }
    return null;
  };
  const findTime = s => {
    let m = s.match(/(?<!\d)([01]?\d|2[0-3]):([0-5]\d)(?!\d)/);
    if (m) return `${m[1].padStart(2, '0')}:${m[2]}`;
    m = s.match(/(오전|오후|아침|저녁|밤|낮)?\s*(\d{1,2})\s*시\s*(?:(\d{1,2})\s*분|(반))?/);
    if (m) {
      let h = +m[2]; const mi = m[4] ? 30 : +(m[3] || 0);
      if (/오후|저녁|밤/.test(m[1] || '') && h < 12) h += 12;
      if (!m[1] && h >= 1 && h <= 6) h += 12;   // '6시'만 있으면 업무 맥락상 오후로 봄
      if (h > 23 || mi > 59) return '';
      return `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`;
    }
    if (/저녁/.test(s)) return '18:00';
    if (/오후/.test(s)) return '14:00';
    if (/오전|아침/.test(s)) return '09:00';
    return '';
  };
  const verbs = /(제출|작성|입력|회신|보고|해\s*주|바랍니다|부탁드려요|부탁드립니다|부탁해요|올려|올리|업로드|게시|공개|탑재|준비|확인|검토|취합|마감|발송|신청)/;
  const out = [];
  // 바로 위의 날짜 없는 줄(예: "1. 두 편으로 나누어 공개")을 기억해 두었다가,
  // 아래 줄이 날짜뿐이면("1) 11.30. 월") 그 줄을 할 일 이름으로 씀
  let ctx = null;
  text.split(/\n+/).map(s => s.trim()).filter(Boolean).forEach(raw => {
    if (/^(감사|수고)/.test(raw) || raw.length < 4) return;
    let line = raw.replace(/^@\S+\s*/, '')                      // @이름 멘션
      .replace(/^[\[(（【].*?[\])）】]\s*/, '')                  // [교무부] 같은 머리표
      .replace(/^\d+\s*[).]\s*(?!\d)/, '')                       // 1. 2) 목록 번호
      .replace(/^[-•·▶▷■□○●]\s*/, '').trim();
    const fd = findDate(line);
    if (!fd) {
      const head = line.replace(/[:：]\s*$/, '').trim();
      ctx = head.length >= 4 && !/(고생|감사|수고|축하)/.test(head) ? { title: head, used: 0 } : ctx;
    }
    if (!fd && !verbs.test(line)) return;
    if (!fd && raw.length < 8) return;
    if (/수정합니다|변경합니다|안내합니다|알려드립니다|공유합니다|부탁\s*하나|^\S+님,/.test(line) && !fd) return;   // 머리말
    const time = findTime(line);
    let note = '';
    const arrow = line.split(/\s*(?:>>|=>|→|->)\s*/);
    if (arrow.length > 1) { line = arrow[0]; note = arrow.slice(1).join(' ').trim(); }
    // "항목 : 날짜" 꼴이면 앞쪽을 제목으로
    const colon = line.match(/^(.+?)\s*[:：]\s*(.+)$/);
    let title = colon && findDate(colon[2]) ? colon[1] : line;
    title = title
      .replace(DATE_RE, '')
      .replace(/\(\s*[월화수목금토일]\s*\)/g, '')
      .replace(/(이번|다음)\s*주\s*[월화수목금토일]요일|(금주|차주)\s*[월화수목금토일]요일|내일|오늘|모레/g, '')
      .replace(/(오전|오후|아침|저녁|밤|낮)?\s*\d{1,2}\s*시(\s*\d{1,2}\s*분|\s*반)?|(?<!\d)\d{1,2}:\d{2}|저녁|오전|오후/g, '')
      .replace(/\s*(까지|전까지|에)\s*/g, ' ')
      .replace(/\s*(해\s*주세요|해\s*주시기 바랍니다|바랍니다|부탁드려요|부탁드립니다|부탁해요|주세요)[.!]?\s*$/, '')
      .replace(/(^|\s)[월화수목금토일](요일)?(?=\s|$)/g, ' ')     // 날짜 뒤에 붙은 요일 한 글자: "11.30. 월"
      .replace(/[.!,\s]+$/, '').replace(/^[.!,\s]+/, '').replace(/\s{2,}/g, ' ').trim();
    if (!title && note) title = note.replace(/\s*(부탁해요|부탁드려요|부탁드립니다|해\s*주세요)[.!]?$/, '');
    let fromCtx = false;
    if (fd && title.replace(/[^가-힣A-Za-z]/g, '').length < 2 && ctx) {
      ctx.used++; fromCtx = true;
      title = `${ctx.title} (${ctx.used}차)`;
    }
    if (!title || title.replace(/[^가-힣A-Za-z]/g, '').length < 2) return;
    if (title.length > 42) title = title.slice(0, 41) + '…';
    const why = fd ? (fd[1] === 'high' ? '날짜가 명시됨' : '요일 표현을 날짜로 환산') : '마감일 언급이 없어 1주 뒤로 추정';
    out.push({ title, date: fd ? ymd(fd[0]) : ymd(addDays(7)), time, conf: fd ? fd[1] : 'low',
      why: why + (fromCtx ? ' · 위 줄 내용으로 이름 붙임' : '') + (time ? ` · ${time}` : '') + (note ? ` · 메모: ${note.slice(0, 30)}` : '') });  });
  // 날짜 줄에 이름을 빌려 준 머리 줄은 따로 할 일로 두지 않음 (날짜 없는 중복)
  return out.filter((it, i) => !(it.conf === 'low' && out.some((o, j) => j !== i && o.title.startsWith(it.title + ' ('))));
}
function gcalUrl(it) {
  const n = new Date(it.date + 'T00:00:00'); n.setDate(n.getDate() + 1);
  const p = new URLSearchParams({ action: 'TEMPLATE', text: `[마감] ${it.title}`, dates: `${it.date.replace(/-/g, '')}/${ymd(n).replace(/-/g, '')}`, details: '에듀-루트에서 등록한 업무 마감일입니다. (알림: D-3, D-1, 당일)' });
  return 'https://calendar.google.com/calendar/render?' + p.toString();
}
// 로드맵에 넣을 업무 후보: 검색한 업무 먼저, 그다음 나머지
const mapDutyKeys = () => [...new Set([...selectedDuties(), ...Object.keys(DUTIES)])];

function viewMessage() {
  const r = MSG.result, imgs = MSG.imgs, removed = ocrRemoved(), conf = ocrConf();
  if (!MSG.mapDuty || !DUTIES[MSG.mapDuty]) MSG.mapDuty = mapDutyKeys()[0];
  $('#app').innerHTML = `
  <span class="sticker">업무 메시지 → 캘린더</span>
  <h1 style="margin-top:12px;font-size:clamp(28px,4vw,42px)">메시지만 넣으면 할 일과 마감일을 뽑아드려요</h1>
  <p class="muted">메신저 내용을 붙여넣거나 캡처 이미지(PNG·JPG·JPEG)를 올려주세요. 이미지는 이 컴퓨터에서 읽고, AI에는 이름·전화번호를 가린 글자만 보내요.</p>
  <div class="msg-grid" style="margin-top:18px">
    <div class="box msg-in">
      <div class="tabs"><span class="chip ${MSG.tab === 'text' ? 'on' : ''}" data-tab="text">텍스트 붙여넣기</span><span class="chip ${MSG.tab === 'img' ? 'on' : ''}" data-tab="img">캡처 이미지${imgs.length ? ` ${imgs.length}` : ''}</span></div>
      ${MSG.tab === 'text' ? `<textarea class="input" id="mt" placeholder="교감선생님 메시지를 여기에 붙여넣으세요">${esc(MSG.text)}</textarea>
        <div class="row" style="margin-top:12px"><button class="btn sm" id="sample">예시 메시지</button><span class="grow"></span><button class="btn primary" id="an">분석하기</button></div>`
      : imgs.length ? `
        <div class="thumbs">
          ${imgs.map((im, i) => `<div class="thumb-wrap">
            <img class="thumb" src="${im.src}" alt="캡처 ${i + 1}">
            <span class="thumb-n">${i + 1}</span>${im.raw == null ? '<span class="thumb-wait">읽는 중</span>' : ''}
            <button class="thumb-x" data-imgdel="${im.id}" title="이 이미지 지우기" aria-label="이 이미지 지우기">✕</button>
          </div>`).join('')}
          ${imgs.length < MAX_IMGS ? `<label class="thumb-add" title="이미지 추가">＋<span>이미지 추가</span><input type="file" id="mi" multiple accept=".png,.jpg,.jpeg,image/png,image/jpeg" hidden></label>` : ''}
        </div>
        <div class="row" style="gap:8px;margin:8px 0 14px"><span class="muted" style="font-size:12px">메시지가 길면 여러 장으로 나눠 올려도 돼요. 번호 순서대로 이어 붙여 읽어요 · Ctrl+V로도 추가돼요</span><span class="grow"></span><button class="btn sm" id="imgClear">모두 지우기</button></div>
        ${MSG.ocr ? `<div class="ocr-run"><div class="row" style="justify-content:space-between"><b>이미지에서 글자를 읽는 중…</b><span class="muted" id="ocrMsg">${MSG.ocr.idx}/${MSG.ocr.total}장 · ${esc(MSG.ocr.msg)} ${MSG.ocr.pct}%</span></div>
          <div class="progress" style="margin-top:10px"><i id="ocrBar" style="width:${MSG.ocr.pct}%"></i></div>
          <p class="muted" style="font-size:12px;margin:8px 0 0">처음 한 번은 한국어 글자 데이터(약 10MB)를 내려받느라 시간이 조금 걸려요</p></div>` : `
        <div class="field"><label style="font-size:13px">이미지에서 읽은 글자 <span class="muted">(${imgs.length}장${conf != null ? ` · 인식 정확도 약 ${conf}%` : ''} · 틀린 글자는 고친 뒤 분석하세요)</span></label><textarea class="input" id="ocr" style="min-height:180px">${esc(MSG.text)}</textarea></div>
        ${removed.length ? `<div class="noise">
          <div class="row" style="gap:8px"><span>${MSG.noClean ? `메신저 잡음 ${removed.length}줄을 <b>정리하지 않은</b> 원문이에요` : `메신저 잡음 <b>${removed.length}줄</b>(시간·이름·버튼 글자 등)을 정리했어요`}</span><span class="grow"></span><button class="btn sm" id="toggleClean">${MSG.noClean ? '다시 정리하기' : '정리 전 원문 보기'}</button></div>
          ${MSG.noClean ? '' : `<details><summary>정리한 줄 보기</summary><ul>${removed.map(l => `<li>${esc(l)}</li>`).join('')}</ul></details>`}
        </div>` : ''}
        <div class="row" style="margin-top:12px"><button class="btn sm" id="reocr">다시 읽기</button><span class="grow"></span><button class="btn primary" id="an">분석하기</button></div>`}` : `
        <label class="drop" style="padding:26px"><b>캡처 이미지 선택</b><div class="muted" style="font-size:13px">PNG · JPG · JPEG · 여러 장 가능(최대 ${MAX_IMGS}장)</div><input type="file" id="mi" multiple accept=".png,.jpg,.jpeg,image/png,image/jpeg" hidden></label>
        <p class="muted" style="font-size:12px;margin:8px 0 0;text-align:center">캡처한 뒤 이 화면에서 <b>Ctrl+V</b>로 바로 붙여넣어도 돼요 · 이미지는 이 컴퓨터 안에서만 읽고 어디로도 보내지 않아요</p>`}
    </div>
    <div>
      ${!r ? `<div class="box empty-state"><h3>분석 결과가 여기에 나와요</h3><p class="muted">① 내가 해야 할 업무 ② 마감 기한으로 <span class="nb">정리해 드려요</span></p></div>` : `
      <h2 style="margin-bottom:12px">분석 결과 ${r.length}건 <span class="tag" style="vertical-align:middle;font-size:13px">${MSG.via === 'ai' ? 'AI(Gemini) 분석' : '규칙 분석'}</span></h2>
      ${!r.length ? '<div class="box" style="padding:16px;margin-bottom:12px">업무 요청 문장을 찾지 못했어요. 문장을 조금 더 넣거나 직접 추가해 주세요.</div>' : ''}
      ${r.map((it, i) => `<div class="box res-row">
        <button class="tool del res-x" data-rdel="${i}" title="이 할 일 빼기" aria-label="이 할 일 빼기">✕</button>
        <span class="n">${i + 1}</span>
        <div style="display:flex;flex-direction:column;gap:8px">
          <div class="field"><label style="font-size:12px;margin:0">① 할 일</label><input class="input" data-ri="${i}" data-f="title" value="${esc(it.title)}" style="padding:7px 10px;border-width:2px"></div>
          <div class="row" style="gap:8px"><div class="field"><label style="font-size:12px;margin:0">② 마감일</label><input type="date" class="input" data-ri="${i}" data-f="date" value="${it.date}" style="padding:6px 10px;border-width:2px;width:auto"></div><div class="field"><label style="font-size:12px;margin:0">시간</label><input type="time" class="input" data-ri="${i}" data-f="time" value="${it.time || ''}" style="padding:6px 10px;border-width:2px;width:auto"></div>
            <span class="conf ${it.conf}">${{ high: '확실', mid: '추정', low: '확인 필요' }[it.conf]}</span><span class="muted" style="font-size:12px">${it.why}</span></div>
        </div></div>`).join('')}
      <button class="addcard" id="radd" style="min-height:56px;width:100%;margin-bottom:12px;background:transparent">＋ 할 일 직접 추가</button>
      ${r.length ? `
      <div class="tomap">
        <label><input type="checkbox" id="toMap" ${S.msgToMap ? 'checked' : ''}> <b>로드맵에도 카드로 추가</b></label>
        <select class="input" id="mapDuty" ${S.msgToMap ? '' : 'disabled'}>${mapDutyKeys().map(k => `<option value="${k}" ${k === MSG.mapDuty ? 'selected' : ''}>${esc(DUTIES[k].name)} 지도</option>`).join('')}</select>
        <p class="muted">켜면 마감일이 있는 달의 로드맵에 ‘메시지’ 카드로도 들어가요. 설정은 기억해 둬요.</p>
      </div>
      <button class="btn primary" id="reg" style="width:100%;padding:14px;font-size:16px">${window.cloudUser && window.cloudUser() ? '구글 캘린더에 자동 등록' : '마감 저장하기'}${S.msgToMap ? ' + 로드맵 추가' : ''}</button>
      <p class="muted" style="font-size:13px;margin:8px 0 0;text-align:center">${window.cloudUser && window.cloudUser() ? '알림: 3일 전 · 1일 전 · 1시간 전' : '오른쪽 위 ‘Google로 로그인’을 하면 구글 캘린더에 자동으로 들어가요'}</p>` : ''}`}
      ${MSG.registered.length ? `<div class="box gcal" style="margin-top:22px">
        <div class="gcal-h"><span>저장한 마감</span><span style="font-size:12px">구글 캘린더</span></div>
        ${MSG.registered.map(it => { const d = new Date(it.date + 'T00:00:00'); return `<div class="gcal-ev"><div class="d">${d.getDate()}<small>${d.getMonth() + 1}월</small></div>
          <div class="grow"><b>[마감] ${esc(it.title)}</b><div class="bell-chips">${it.eventId ? '<span style="background:var(--green);color:#fff">구글 캘린더 등록됨</span><span>3일 전</span><span>1일 전</span><span>1시간 전</span>' : it.pending ? '<span>등록하는 중…</span>' : '<span>이 앱에만 저장</span>'}${it.map ? `<span style="background:var(--mint-2);color:var(--sb)">${esc(it.map)} 지도에도 추가</span>` : ''}</div></div>
          ${it.eventId ? '' : `<a class="btn sm" href="${gcalUrl(it)}" target="_blank" rel="noopener">캘린더에 직접 추가 ↗</a>`}</div>`; }).join('')}
      </div>` : ''}
    </div>
  </div>`;
  $$('[data-tab]').forEach(b => b.onclick = () => { MSG.tab = b.dataset.tab; render(); });
  $('#sample')?.addEventListener('click', () => { MSG.text = SAMPLE_MSG; render(); });
  $('#mt')?.addEventListener('input', e => MSG.text = e.target.value);
  $('#mi')?.addEventListener('change', e => addMsgImages(e.target.files));
  $('#reocr')?.addEventListener('click', () => { MSG.imgs.forEach(i => i.raw = null); MSG.result = null; runOcrQueue(); });
  $('#toggleClean')?.addEventListener('click', () => { MSG.noClean = !MSG.noClean; combineMsg(); MSG.result = null; render(); });
  // 이미지 지우기 · 모두 지우기 (알림의 ‘되돌리기’로 되살림)
  const dropImgs = (ids, label) => {
    const prev = { imgs: [...MSG.imgs], text: MSG.text, result: MSG.result, edited: MSG.edited };
    const wasEdited = MSG.edited;
    MSG.imgs = MSG.imgs.filter(i => !ids.includes(i.id)); MSG.result = null;
    if (!MSG.imgs.length) { MSG.ocrRun = (MSG.ocrRun || 0) + 1; MSG.ocr = null; }
    if (!MSG.ocr) combineMsg();
    render();
    toast(wasEdited ? `${label} · 직접 고친 글자는 이미지 기준으로 다시 맞췄어요` : label, () => {
      MSG.imgs = prev.imgs; MSG.text = prev.text; MSG.result = prev.result; MSG.edited = prev.edited; render();
      if (MSG.imgs.some(i => i.raw == null)) runOcrQueue();
    });
  };
  $$('[data-imgdel]').forEach(b => b.onclick = () => dropImgs([b.dataset.imgdel], '이미지를 지웠어요'));
  $('#imgClear')?.addEventListener('click', () => dropImgs(MSG.imgs.map(i => i.id), `이미지 ${MSG.imgs.length}장을 모두 지웠어요`));
  $$('[data-rdel]').forEach(b => b.onclick = () => {
    const i = +b.dataset.rdel, it = MSG.result[i];
    MSG.result.splice(i, 1); render();
    toast('할 일을 뺐어요', () => { MSG.result.splice(i, 0, it); render(); });
  });
  $('#radd')?.addEventListener('click', () => {
    MSG.result.push({ title: '', date: ymd(addDays(7)), conf: 'low', why: '직접 추가 · 마감일을 정해주세요' }); render();
    $(`[data-ri="${MSG.result.length - 1}"][data-f="title"]`)?.focus();
  });
  $('#ocr')?.addEventListener('input', e => { MSG.text = e.target.value; MSG.edited = true; });
  $('#an')?.addEventListener('click', async () => {
    const src = (MSG.tab === 'text' ? $('#mt') : $('#ocr')).value;
    if (!src.trim()) return toast('메시지를 먼저 넣어주세요');
    MSG.text = src;
    const b = $('#an'); b.disabled = true; b.textContent = '분석하는 중…';
    // 이름·전화번호를 가린 글자만 AI에 보내고, 안 되면 규칙으로
    let items = null, note = '';
    try {
      const data = await aiCall('message', { text: maskPII(src).text }, 30000);
      items = (data.items || []).filter(it => it && String(it.title || '').trim()).map(it => {
        const date = /^\d{4}-\d{2}-\d{2}$/.test(it.date || '') ? it.date : '';
        const time = /^\d{2}:\d{2}$/.test(it.time || '') ? it.time : '';
        const conf = date ? (['high', 'mid'].includes(it.conf) ? it.conf : 'mid') : 'low';
        return { title: String(it.title).trim().slice(0, 60), date: date || ymd(addDays(7)), time, conf,
          why: `AI · ${date ? String(it.why || '날짜 확인').slice(0, 30) : '마감 언급이 없어 1주 뒤로 추정'}${time ? ` · ${time}` : ''}` };
      });
    } catch (e) { if (e.code !== 'off') note = aiErrText(e); }
    // AI가 날짜를 비워 둔 할 일은 규칙 분석이 같은 줄에서 찾은 날짜로 채움 (제목 글자 겹침으로 짝 찾기)
    const rule = parseMessage(src);
    if (items) {
      const bi = s => { const t = normK(s); return new Set([...Array(Math.max(0, t.length - 1))].map((_, i) => t.slice(i, i + 2))); };
      const sim = (a, b) => { const A = bi(a), B = bi(b); let n = 0; A.forEach(x => B.has(x) && n++); return n / Math.max(1, Math.min(A.size, B.size)); };
      items.forEach(it => {
        if (it.conf !== 'low') return;
        const best = rule.filter(r => r.conf !== 'low').map(r => [r, sim(it.title, r.title)]).sort((a, b) => b[1] - a[1])[0];
        if (best && best[1] >= 0.3) Object.assign(it, { date: best[0].date, time: it.time || best[0].time, conf: best[0].conf, why: `AI + 규칙 · ${best[0].why}` });
      });
      // 날짜가 분명히 적힌 할 일을 AI가 빠뜨렸으면 규칙 결과에서 덧붙임
      // (AI가 같은 날짜로 이미 뽑았으면 이름이 달라도 같은 할 일로 봄: "릴스 1편 공개" ↔ "두 편으로 나누어 공개 (1차)")
      rule.filter(r => r.conf === 'high' && !items.some(it => it.date === r.date || sim(it.title, r.title) >= 0.3))
        .forEach(r => items.push({ ...r, why: `규칙으로 추가 · ${r.why}` }));
    }
    MSG.via = items ? 'ai' : 'rule';
    MSG.result = items || rule;
    if (S.view !== 'message') return;
    render(); toast(note || `할 일 ${MSG.result.length}건을 찾았어요`);
  });
  $$('[data-ri]').forEach(inp => inp.onchange = () => MSG.result[+inp.dataset.ri][inp.dataset.f] = inp.value);
  $('#toMap')?.addEventListener('change', e => { S.msgToMap = e.target.checked; save(); render(); });
  $('#mapDuty')?.addEventListener('change', e => { MSG.mapDuty = e.target.value; });
  $('#reg')?.addEventListener('click', () => {
    if (MSG.result.some(it => !it.title.trim())) return toast('할 일이 비어 있는 줄이 있어요. 채우거나 ✕로 빼주세요');
    const items = MSG.result.map(it => ({ ...it }));
    // 로그인했으면 실제 구글 캘린더에 등록 (권한 창이 필요하면 이 클릭 안에서 바로 열려야 해서 가장 먼저 부름)
    const cal = window.cloudUser && window.cloudUser() ? window.cloudAddEvents(items) : null;
    const k = S.msgToMap ? MSG.mapDuty : null;
    snapshot(k ? '마감 저장 + 로드맵 추가' : '마감 저장');
    const ids = items.map(() => 'd' + Math.random().toString(36).slice(2, 8));
    items.forEach((it, i) => {
      S.deadlines.push({ id: ids[i], title: it.title, date: it.date, time: it.time || '', src: '업무 메시지' });
      if (k) {
        const d = new Date(it.date + 'T00:00:00');
        mineOf(k).push({ id: 'm' + Math.random().toString(36).slice(2, 8), m: d.getMonth() + 1, week: `${Math.min(4, Math.ceil(d.getDate() / 7))}주`,
          title: it.title, summary: `업무 메시지에서 추가 · 마감 ${fmtD(it.date)}`, custom: true, fromMsg: true, tips: [] });
      }
      it.map = k ? DUTIES[k].name : ''; it.pending = !!cal;
      MSG.registered.push(it);
    });
    if (k && !S.tags.some(t => dutyOfWord(t) === k)) S.tags.push(DUTIES[k].aliases[0]);
    const n = items.length;
    MSG.result = null; save(); render();
    if (!cal) return toast(`마감 ${n}건을 저장했어요. Google로 로그인하면 구글 캘린더에도 자동으로 들어가요`, true);
    toast('구글 캘린더에 등록하는 중…');
    cal.then(r => {
      items.forEach((it, i) => { it.pending = false; const d = S.deadlines.find(x => x.id === ids[i]); if (d && it.eventId) d.eventId = it.eventId; });
      save(); if (S.view === 'message' || S.view === 'deadlines') render();
      if (r.ok) toast(`구글 캘린더에 ${r.ok}건 등록했어요 · 알림 3일 전, 1일 전, 당일 오전 8시${r.fail ? ` (${r.fail}건 실패)` : ''}`);
      else toast(r.auth ? '구글 캘린더에 등록하지 못했어요. 마감은 이 앱에 저장돼 있어요' : '캘린더 권한을 받지 못해 이 앱에만 저장했어요');
    });
  });
}

/* ================= 5. 내 마감 ================= */
let DL_EDIT = null;
function viewDeadlines() {
  const list = [...S.deadlines].sort((a, b) => a.date.localeCompare(b.date));
  $('#app').innerHTML = `
  <span class="sticker">내 마감</span>
  <h1 style="margin:12px 0 6px;font-size:clamp(28px,4vw,42px)">놓치면 안 되는 마감 ${list.length}건</h1>
  <p class="muted" style="margin:0 0 18px;font-size:13px">✎로 고치고 ✕로 지워요 · Ctrl+Z 되돌리기</p>
  ${!list.length ? `<div class="box empty-state"><h3>등록된 마감이 없어요</h3><button class="btn primary" data-go="message">메시지로 마감 등록하기</button></div>` : ''}
  ${list.map(d => {
    const n = dday(d.date), cls = n < 0 ? 'past' : n <= 3 ? 'hot' : '';
    if (DL_EDIT === d.id) return `
    <form class="box dl dl-edit" data-dlform="${d.id}">
      <div class="dday ${cls}">${n < 0 ? '지남' : n === 0 ? 'D-DAY' : 'D-' + n}</div>
      <div class="row" style="gap:8px"><input class="input grow" name="title" value="${esc(d.title)}" style="min-width:200px"><input type="date" class="input" name="date" value="${d.date}" style="width:auto"></div>
      <div class="row" style="gap:6px"><button type="button" class="btn sm" data-dlcancel>취소</button><button class="btn sm primary">저장</button></div>
    </form>`;
    return `
    <div class="box dl">
      <div class="dday ${cls}">${n < 0 ? '지남' : n === 0 ? 'D-DAY' : 'D-' + n}</div>
      <div><b style="font-size:17px">${esc(d.title)}</b><div class="muted" style="font-size:13px">${fmtD(d.date)} · 출처: ${esc(d.src)} ${n >= 0 && n <= 3 ? '· <b style="color:var(--red)">알림 발송 중</b>' : ''}</div></div>
      <div class="row" style="gap:4px">${d.eventId ? '<span class="tag" style="background:var(--mint-2);color:var(--sb)">구글 캘린더 등록됨</span>' : `<a class="btn sm" href="${gcalUrl(d)}" target="_blank" rel="noopener">캘린더에 추가 ↗</a>`}
        <button class="tool" data-dledit="${d.id}" title="고치기" aria-label="고치기">✎</button>
        <button class="tool del" data-dldel="${d.id}" title="지우기" aria-label="지우기">✕</button>
        <button class="btn sm primary" data-fin="${d.id}">✓ 완료</button></div>
    </div>`; }).join('')}
  <p class="muted" style="font-size:13px;margin-top:20px">알림 규칙: 마감 D-3부터 상단 배너 + 캘린더 알림(3일 전 · 1일 전 · 당일)</p>`;
  const find = id => S.deadlines.find(d => d.id === id);
  $$('[data-fin]').forEach(b => b.onclick = () => { const d = find(b.dataset.fin); snapshot(`‘${d.title}’ 완료`); S.deadlines = S.deadlines.filter(x => x !== d); save(); render(); toast('마감 업무를 완료했어요', true); });
  $$('[data-dldel]').forEach(b => b.onclick = () => { const d = find(b.dataset.dldel); snapshot(`‘${d.title}’ 삭제`); S.deadlines = S.deadlines.filter(x => x !== d); save(); render(); toast('마감을 지웠어요', true); });
  $$('[data-dledit]').forEach(b => b.onclick = () => { DL_EDIT = b.dataset.dledit; render(); $('[data-dlform] input')?.focus(); });
  $$('[data-dlform]').forEach(f => {
    f.onsubmit = e => {
      e.preventDefault();
      const d = find(f.dataset.dlform), title = $('[name=title]', f).value.trim(), date = $('[name=date]', f).value;
      if (!title || !date) return toast('할 일과 날짜를 모두 채워주세요');
      snapshot(`‘${d.title}’ 수정`); Object.assign(d, { title, date }); DL_EDIT = null; save(); render(); toast('마감을 고쳤어요', true);
    };
    $('[data-dlcancel]', f).onclick = () => { DL_EDIT = null; render(); };
    f.onkeydown = e => { if (e.key === 'Escape') { DL_EDIT = null; render(); } };
  });
}

/* ---------------- 렌더 · 시작 ---------------- */
// 가운뎃점 바로 뒤에서 줄이 바뀌지 않게 (편성·운영 → 한 덩어리)
function keepDots(root) {
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n;
  while ((n = tw.nextNode())) if (/[^\s\u2060]·[^\s\u2060]/.test(n.textContent)) n.textContent = n.textContent.replace(/([^\s\u2060])·(?=[^\s\u2060])/g, '$1\u2060·\u2060');
  // 짧은 괄호 안(12자 이하)은 한 덩어리로: (희망교 대상)
  const tw2 = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let m;
  while ((m = tw2.nextNode())) if (/\([^()]{1,12}\)/.test(m.textContent)) m.textContent = m.textContent.replace(/\([^()]{1,12}\)/g, s => s.replace(/ /g, '\u00a0'));
}
function render() {
  if (!S.profile) S.view = 'onboard';
  renderChrome();
  ({ onboard: viewOnboard, home: viewHome, roadmap: viewRoadmap, upload: viewUpload, message: viewMessage, deadlines: viewDeadlines }[S.view] || viewHome)();
  keepDots(document.getElementById('app')); keepDots(document.getElementById('alertbar'));
}
document.addEventListener('click', e => { const g = e.target.closest('[data-go]'); if (g && S.profile) { e.preventDefault(); closeModal(); go(g.dataset.go); } });
$('#profileChip').onclick = () => { S.view = 'onboard'; render(); };
render();
