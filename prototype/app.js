/* =========================================================
   에듀-루트 — 공통 UI · 온보딩 · 검색 · 로드맵
   ========================================================= */

/* ---------------- 공통 UI ---------------- */
function toast(msg, undoable) {
  $$('.toast').forEach(x => x.remove());
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
  // undoable: true면 전체 되돌리기(Ctrl+Z), 함수면 그 화면 전용 되살리기
  if (undoable) { const b = document.createElement('button'); b.className = 'toast-undo'; b.textContent = '되돌리기'; b.onclick = () => { t.remove(); typeof undoable === 'function' ? undoable() : undo(); }; t.appendChild(b); }
  document.body.appendChild(t); setTimeout(() => t.remove(), undoable ? 5000 : 2600);
}

/* ---------------- 되돌리기 (Ctrl+Z) / 다시 실행 (Ctrl+Y) ---------------- */
// 사용자가 바꾸는 데이터만 스냅샷으로 저장 (최근 50번)
const HIST = [], REDO = [];
const undoState = () => JSON.stringify({ mine: S.mine, checks: S.checks, fb: S.fb, uploads: S.uploads, deadlines: S.deadlines });
function snapshot(label) { HIST.push({ label, s: undoState() }); if (HIST.length > 50) HIST.shift(); REDO.length = 0; }
function restore(from, to, verb) {
  const h = from.pop(); if (!h) return toast(verb === '되돌렸어요' ? '되돌릴 작업이 없어요' : '다시 실행할 작업이 없어요');
  to.push({ label: h.label, s: undoState() });
  Object.assign(S, JSON.parse(h.s)); EDIT_ID = null; save(); render(); toast(`${verb} · ${h.label}`);
}
const undo = () => restore(HIST, REDO, '되돌렸어요');
const redo = () => restore(REDO, HIST, '다시 실행했어요');
document.addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
  // 글자 입력 중에는 브라우저 기본 되돌리기(글자 단위)를 그대로 씀
  if (e.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
  const k = e.key.toLowerCase();
  if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
  else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); redo(); }
});

// 공유 지도는 그대로 두고, 처음 고칠 때 내 로드맵으로 복사
let EDIT_ID = null;
const mineOf = k => S.mine[k] || (S.mine[k] = JSON.parse(JSON.stringify(tasksOf(k))));
function modal(html, onMount) {
  const L = $('#layer');
  L.innerHTML = `<div class="modal-bg"><div class="modal box">${html}<button class="btn sm x" data-close>✕</button></div></div>`;
  const bg = $('.modal-bg', L);
  bg.addEventListener('click', e => { if (e.target === bg || e.target.closest('[data-close]')) closeModal(); });
  onMount && onMount($('.modal', L));
}
const closeModal = () => $('#layer').innerHTML = '';
function go(view) { S.view = view; save(); render(); window.scrollTo({ top: 0, behavior: 'smooth' }); }

function renderChrome() {
  const views = [['home','업무 찾기'],['roadmap','로드맵'],['upload','공문 올리기'],['message','메시지 → 캘린더'],['deadlines','마감']];
  const hot = S.deadlines.filter(d => dday(d.date) >= 0 && dday(d.date) <= 3);
  $('#nav').innerHTML = S.profile ? views.map(([v,l]) => `<button data-go="${v}" class="${S.view===v?'on':''}">${l}${v==='deadlines' && S.deadlines.length ? `<span class="cnt">${S.deadlines.length}</span>` : ''}</button>`).join('') : '';
  $('#profileChip').textContent = S.profile ? `${S.profile.level} · ${S.profile.office}` : '소속 선택 전';
  $('#alertbar').innerHTML = S.profile && hot.length ? `<div class="alertbar"><div class="wrap"><span class="bell"></span> 마감 임박
    ${hot.map(d => `<span class="tag">${dday(d.date) ? 'D-' + dday(d.date) : 'D-DAY'} · ${esc(d.title)}</span>`).join('')}
    <button class="btn sm" data-go="deadlines" style="margin-left:auto">마감 확인하기</button></div></div>` : '';
}

/* ================= 0. 온보딩 ================= */
function viewOnboard() {
  const p = S.profile || {}; const tmp = { level: p.level || '', sido: p.sido || '', office: p.office || '' };
  const c = S.consent || { svc: false, share: true, fb: true };
  $('#app').innerHTML = `
  <section class="hero">
    <div>
      <span class="sticker">Edu-Route · 학교 업무 내비게이터</span>
      <h1>흩어진 공문을<br><span class="hl">1년 업무 지도</span>로.</h1>
      <p class="lead">작년 공문으로 올해 할 일을 한눈에.</p>
      <div class="box" style="padding:28px;display:flex;flex-direction:column;gap:22px">
        <div class="field"><label>학교급</label><div class="seg" id="lv">${LEVELS.map(l => `<button data-v="${l}" class="${tmp.level===l?'on':''}">${l}</button>`).join('')}</div></div>
        <div class="row">
          <div class="field grow"><label>시·도</label><select class="input" id="sido"><option value="">선택</option>${SIDO.map(s => `<option ${tmp.sido===s?'selected':''}>${s}</option>`).join('')}</select></div>
          <div class="field grow"><label>교육지원청</label><input class="input" id="office" list="officeList" autocomplete="off" placeholder="시·도를 먼저 선택"><datalist id="officeList"></datalist></div>
        </div>
        <div class="count-preview" id="preview">소속은 공문 분류와, 같은 업무 선생님들이 공유한 지도를 찾는 데 쓰여요</div>
        <div class="consent">
          <b>데이터 이용 동의</b>
          <label><input type="checkbox" id="c1" ${c.svc?'checked':''}><span><span class="req">[필수]</span> 서비스 이용·AI 분석<small>원본 파일은 이 브라우저에서만 읽어요 · <span class="nb">AI(Google Gemini)에는 개인정보를 가린 글자만</span></small></span></label>
          <label><input type="checkbox" id="c2" ${c.share?'checked':''}><span>[선택] 업무 지도 공유<small>공개 공문의 업무 카드만 익명으로</small></span></label>
          <label><input type="checkbox" id="c3" ${c.fb?'checked':''}><span>[선택] 내 팁 공개<small>연도·학교급·업무로만 표시</small></span></label>
        </div>
        <button class="btn primary" id="start" style="font-size:15px;padding:13px">시작하기</button>
      </div>
    </div>
    <div class="floaters" aria-hidden="true">
      <div class="box card-f float-1"><div class="muted" style="font-size:14px;font-weight:600;margin-bottom:10px">3월 · 할 일 4개</div><div style="display:grid;gap:10px"><span class="hf-tickline"><i class="hf-tick"></i>공동체 운영계획 제출</span><span class="hf-tickline"><i class="hf-tick is-late"></i>성적관리위원회 개최</span></div></div>
      <div class="box card-f float-2"><div style="display:flex;align-items:center;justify-content:space-between"><span class="hf-badge">D-3</span><img src="google-calendar.svg" alt="" width="28" height="30"></div><p style="margin:12px 0 0;font-size:18px;line-height:1.4">마감일은<br><b>구글 캘린더</b>로.</p></div>
      <div class="box card-f float-3"><div style="font-size:14px;font-weight:700;color:#8a6a2f">선배 팁</div><p style="margin:8px 0 0;font-size:19px;word-break:keep-all">“3월 첫 주에 구성하세요.”</p></div>
    </div>
  </section>`;
  // 교육지원청: 목록에서 고르거나 직접 입력
  const fillOffice = () => {
    if (tmp.sido && !tmp.office) tmp.office = officesOf(tmp.sido)[0];
    $('#officeList').innerHTML = tmp.sido ? officesOf(tmp.sido).map(o => `<option value="${esc(o)}">`).join('') : '';
    $('#office').value = tmp.office; $('#office').placeholder = tmp.sido ? '목록에서 고르거나 직접 입력' : '시·도를 먼저 선택';
  };
  $$('#lv button').forEach(b => b.onclick = () => { tmp.level = b.dataset.v; $$('#lv button').forEach(x => x.classList.toggle('on', x === b)); });
  $('#sido').onchange = e => { tmp.sido = e.target.value; tmp.office = ''; fillOffice(); };
  $('#office').oninput = e => { tmp.office = e.target.value.trim(); };
  fillOffice();
  $('#start').onclick = () => {
    if (!tmp.level || !tmp.sido || !tmp.office) return toast('학교급 · 시·도 · 교육지원청을 모두 골라주세요');
    if (!$('#c1').checked) return toast('필수 동의 항목에 체크해 주세요');
    S.profile = tmp; S.consent = { svc: true, share: $('#c2').checked, fb: $('#c3').checked, ver: 'v1.0', at: new Date().toISOString() };
    toast(`${tmp.office} · ${tmp.level}로 저장했어요`); go('home');
  };
}

/* ================= 1. 홈 · 검색 ================= */
function viewHome() {
  const popular = ['연구','학폭','진로','정보','체육','상담','평가','교권'];
  $('#app').innerHTML = `
  <section class="search-hero">
    <span class="sticker">업무 검색</span>
    <h1>올해 어떤 업무를 맡으셨나요?</h1>
    <p class="muted">업무명을 키워드로 입력하세요. 학교마다 다른 이름도 함께 찾아드려요.</p>
    <div class="searchbox">
      <div class="search-inner" id="sbox">
        ${S.tags.map(t => `<span class="tagchip">#${esc(t)}<button data-rm="${esc(t)}" aria-label="삭제">✕</button></span>`).join('')}
        <input id="q" placeholder="${S.tags.length ? '키워드 추가…' : '예: 연구, 학폭, 진로, 정보…'}" autocomplete="off">
        <button class="btn primary" id="find" style="padding:12px 24px">지도 찾기</button>
      </div>
      <div class="ac box hidden" id="ac"></div>
    </div>
    <div class="hashtags">${popular.map(p => `<button class="chip" data-hash="${p}">#${p}</button>`).join('')}</div>
    <p class="muted" style="font-size:12px;margin-top:12px">자주 찾는 업무 키워드</p>
  </section>
  ${window.cloudUser && window.cloudUser() ? '' : `<section class="box login-why">
    <b>로그인은 선택이에요</b>
    <p>로그인하지 않아도 모든 분석 기능을 쓸 수 있어요. 로그인하면 이런 게 더 돼요.</p>
    <ul><li><b>구글 캘린더 자동 등록</b> · 마감일과 알림이 휴대폰 캘린더로</li><li><b>어느 기기에서든 이어 쓰기</b> · 학교 PC와 집 PC가 같은 지도</li><li><b>다른 선생님의 지도·팁 보기</b> · 같은 업무를 먼저 해 본 선생님이 공유한 카드</li></ul>
    <button class="btn sm primary" id="loginWhy">Google로 로그인</button>
  </section>`}
  <section class="howto">
    <div class="box"><div class="num">01</div><h3>키워드로 검색</h3><p>‘학폭’을 입력해도 생활부장·인성부장 자료까지 함께 찾아요.</p></div>
    <div class="box"><div class="num">02</div><h3>1년 지도 확인</h3><p>작년 공문을 분석한 월별 할 일과 선배의 팁을 확인해요.</p></div>
    <div class="box"><div class="num">03</div><h3>마감은 캘린더로</h3><p>업무 메시지를 올리면 마감일을 구글 캘린더에 등록해요.</p></div>
  </section>`;
  const q = $('#q'), ac = $('#ac');
  let sel = -1, list = [];
  const showAc = () => {
    const v = q.value.trim();
    if (!v) { ac.classList.add('hidden'); return; }
    list = ALL_KW.filter(k => !S.tags.includes(k) && (k.includes(v) || (isCho(v) && cho(k).startsWith(v)))).slice(0, 7);
    if (!list.length) { ac.classList.add('hidden'); return; }
    sel = -1;
    ac.innerHTML = list.map((k, i) => `<button data-i="${i}"><span>#${k}</span><span class="muted" style="font-size:12px">${esc(DUTIES[dutyOfWord(k)]?.name || '')}</span></button>`).join('');
    ac.classList.remove('hidden');
    $$('button', ac).forEach(b => b.onmousedown = e => { e.preventDefault(); submit(list[+b.dataset.i]); });
  };
  q.oninput = showAc;
  q.onkeydown = e => {
    if (e.isComposing) return;
    const bs = $$('button', ac);
    if (e.key === 'ArrowDown' && bs.length) { e.preventDefault(); sel = (sel + 1) % bs.length; }
    else if (e.key === 'ArrowUp' && bs.length) { e.preventDefault(); sel = (sel - 1 + bs.length) % bs.length; }
    else if (e.key === 'Enter') { e.preventDefault(); submit(sel >= 0 && !ac.classList.contains('hidden') ? list[sel] : q.value.trim()); return; }
    else if (e.key === 'Backspace' && !q.value && S.tags.length) { S.tags.pop(); save(); render(); setTimeout(() => $('#q').focus()); return; }
    bs.forEach((b, i) => b.classList.toggle('sel', i === sel));
  };
  q.onblur = () => setTimeout(() => ac.classList.add('hidden'), 120);
  $('#find').onclick = () => submit(q.value.trim());
  $$('[data-rm]').forEach(b => b.onclick = () => { S.tags = S.tags.filter(t => t !== b.dataset.rm); save(); render(); });
  $$('[data-hash]').forEach(b => b.onclick = () => submit(b.dataset.hash));
  $('#loginWhy')?.addEventListener('click', () => $('#authBtn')?.click());
  setTimeout(() => q.focus());
}

function submit(word) {
  if (!word) { if (S.tags.length) return openRoadmap(); return toast('업무 키워드를 입력해 주세요'); }
  word = word.replace(/^#/, '');
  if (!S.tags.includes(word)) S.tags.push(word);
  save(); suggestModal(word);
}

/* 유사 키워드 추천 팝업 */
function suggestModal(word) {
  const k = dutyOfWord(word);
  let sugs = [];
  if (k) {
    const own = DUTIES[k].aliases.filter(a => a !== word).map(a => ({ w: a, why: `학교에 따라 ‘${DUTIES[k].name}’ 업무를 이렇게도 불러요` }));
    const rel = DUTIES[k].related.flatMap(r => DUTIES[r].aliases.slice(0, 2).map(a => ({ w: a, why: `연관 업무 · ${DUTIES[r].name}` })));
    sugs = [...own, ...rel].filter(s => !S.tags.includes(s.w)).slice(0, 10);
  }
  if (!sugs.length) return openRoadmap();
  modal(`
    <span class="sticker">비슷한 업무 이름</span>
    <h2>혹시 이 이름으로도 불리나요?</h2>
    <p class="muted" style="margin:6px 0 0">‘<b>${esc(word)}</b>’와 공통점이 있는 키워드예요. 학교마다 업무 이름이 달라서, 내 업무 범위에 해당하는 것만 골라주세요. 고른 키워드의 자료까지 함께 모아 지도를 그려요.</p>
    <div class="sug-list">${sugs.map((s, i) => `<label class="sug"><input type="checkbox" data-i="${i}"><span><b>#${esc(s.w)}</b><span class="why">${esc(s.why)}</span></span></label>`).join('')}</div>
    <div class="row"><input class="input grow" id="addkw" placeholder="+ 직접 키워드 추가 (예: 수업나눔)" style="max-width:300px"><span class="grow"></span>
      <button class="btn" id="skip">건너뛰기</button><button class="btn primary" id="ok">태그로 추가하고 지도 보기</button></div>`,
  m => {
    $$('.sug input', m).forEach(c => c.onchange = () => c.closest('.sug').classList.toggle('on', c.checked));
    $('#skip', m).onclick = () => { closeModal(); openRoadmap(); };
    $('#ok', m).onclick = () => {
      $$('.sug input:checked', m).forEach(c => { const w = sugs[+c.dataset.i].w; if (!S.tags.includes(w)) S.tags.push(w); });
      const extra = $('#addkw', m).value.trim(); if (extra && !S.tags.includes(extra)) S.tags.push(extra);
      save(); closeModal(); openRoadmap();
    };
  });
}

function openRoadmap() {
  const ds = selectedDuties().filter(hasData);
  S.month = null; S.edit = false; go('roadmap');
  if (ds.length) toast(`${ds.map(k => DUTIES[k].name).join(' + ')} 업무 지도를 불러왔어요`);
}

/* ================= 2. 로드맵 ================= */
const monthOrder = () => S.startFeb ? [2,3,4,5,6,7,8,9,10,11,12,1] : [1,2,3,4,5,6,7,8,9,10,11,12];
function docLabel(t) {
  const p = S.profile;
  const when = t.date ? ` (${t.date})` : '';
  if (t.org === 'upload') return t.docNo ? `${t.docNo}${when}` : `올린 공문${when}`;
  if (t.org === 'register') return `문서등록대장 No.${t.no || '-'}${when}`;
  return `기본 일정 · ${p.level} 일반적인 연간 흐름`;
}

function viewRoadmap() {
  const keys = selectedDuties();
  const withData = keys.filter(hasData);
  if (!S.tags.length) {
    $('#app').innerHTML = `<div class="box empty-state"><h2>아직 검색한 업무가 없어요</h2><p>담당 업무 키워드부터 검색해 볼까요?</p><button class="btn primary" data-go="home">업무 검색하기</button></div>`;
    return;
  }
  if (!withData.length) return viewEmpty();

  // 공유 카드·팁을 불러오고, 새로 받으면 다시 그림 (cloud.js)
  if (window.cloudLoadShared) window.cloudLoadShared(withData.map(k => DUTIES[k].name));
  const items = withData.flatMap(k => tasksOf(k).map(t => ({ ...t, duty: k })));
  const byM = m => items.filter(t => t.m === m).sort((a, b) => a.week.localeCompare(b.week));
  const curM = TODAY.getMonth() + 1;
  if (S.month == null) S.month = byM(curM).length ? curM : monthOrder().find(m => byM(m).length);
  const doneN = items.filter(t => S.checks[t.id]).length;
  const tipN = items.reduce((n, t) => n + t.tips.length + (S.fb[t.id] || []).length, 0);
  const pct = Math.round(doneN / items.length * 100) || 0;
  const m = S.month, col = MONTH_COLORS[m - 1];
  const customized = withData.some(k => S.mine[k]);

  $('#app').innerHTML = `
  <div class="rm-head">
    <div class="grow">
      <div class="row" style="gap:6px">${S.tags.map(t => `<span class="tagchip" style="padding:3px 12px">#${esc(t)}</span>`).join('')}<button class="btn sm" data-go="home">+ 키워드</button></div>
      <h1 style="margin-top:16px">${withData.map(k => esc(DUTIES[k].name)).join(' + ')} 1년 업무 지도</h1>
      <div class="rm-meta">
        <span class="tag">${esc(S.profile.office)} · ${S.profile.level}</span>
        <span class="tag">전년도 기준 예상 일정</span>
        <span class="tag">업무 ${items.length}개</span>
        <span class="tag" style="background:var(--gold-l);color:#8a6a2f">선배 팁 ${tipN}개</span>
        ${customized ? '<span class="tag" style="background:var(--mint-2);color:var(--sb)">내가 고친 로드맵</span>' : ''}
      </div>
    </div>
    <div>
      <div style="font-size:13px;margin-bottom:8px;display:flex;justify-content:space-between"><span class="muted">올해 진행률</span><b style="color:var(--green)">${pct}% <span class="muted" style="font-weight:500">· ${doneN}/${items.length}</span></b></div>
      <div class="progress"><i style="width:${pct}%"></i></div>
    </div>
  </div>

  <div class="toolbar">
    <span class="chip ${S.startFeb ? 'on' : ''}" data-order="1">학년도 (2월→1월)</span>
    <span class="chip ${!S.startFeb ? 'on' : ''}" data-order="0">달력 (1월→12월)</span>
    <span class="grow"></span>
    <span class="muted" style="font-size:12px">카드의 ✎로 고치고 ✕로 지워요 · Ctrl+Z 되돌리기</span>
    <button class="btn sm" id="resetMenu">지도 초기화</button>
    <button class="btn sm primary" data-go="upload">올해 공문 추가</button>
  </div>

  <div class="arrow-scroll"><div class="arrow-wrap"><div class="arrow">
    ${monthOrder().map(mm => { const ts = byM(mm); return `
      <button class="mbtn ${mm === m ? 'sel' : ''} ${ts.length ? '' : 'empty'}" style="--c:${MONTH_COLORS[mm - 1]}" data-m="${mm}">
        ${mm === curM ? '<span class="now">NOW</span>' : ''}
        <span class="m">${mm}월</span><span class="c">${ts.length}건</span>
        <span class="dots">${ts.slice(0, 6).map(t => `<i class="${S.checks[t.id] ? 'd' : ''}"></i>`).join('')}</span>
      </button>`; }).join('')}
  </div></div></div>

  <div class="month-title" style="--c:${col}">
    <span class="big">${m}월</span>
    <h2>${m}월에 할 일 ${byM(m).length}개</h2>
    <span class="muted" style="font-size:13px">완료한 업무는 체크해 두세요</span>
  </div>
  <div class="cards">
    ${byM(m).map(t => taskCard(t, withData.length > 1)).join('')}
    <div class="addcard" id="addCard">＋ ${m}월에 업무 추가</div>
  </div>`;

  $$('[data-order]').forEach(b => b.onclick = () => { S.startFeb = b.dataset.order === '1'; save(); render(); });
  $$('.mbtn').forEach(b => b.onclick = () => { S.month = +b.dataset.m; save(); render(); });
  $$('[data-check]').forEach(b => b.onclick = () => {
    const id = b.dataset.check; snapshot(S.checks[id] ? '완료 해제' : '완료 체크'); S.checks[id] = !S.checks[id]; save(); render();
    if (S.checks[id]) { const c = $(`[data-card="${id}"]`); c && c.classList.add('justdone'); toast('완료로 표시했어요'); }
  });
  $$('[data-doc]').forEach(b => b.onclick = () => docModal(items.find(t => t.id === b.dataset.doc)));
  $$('[data-ask]').forEach(b => b.onclick = () => askModal(items.find(t => t.id === b.dataset.ask)));
  $$('[data-tips]').forEach(b => b.onclick = () => $(`#tips-${b.dataset.tips}`).classList.toggle('hidden'));
  $$('[data-tipform]').forEach(f => f.onsubmit = e => {
    e.preventDefault();
    const id = f.dataset.tipform, text = $('textarea', f).value.trim();
    if (!text) return toast('경험을 한 줄이라도 적어주세요');
    snapshot('선배 팁 추가');
    const tip = { who: `${TODAY.getFullYear()} · 나 (${S.consent.fb ? '익명 공개' : '비공개'})`, type: $('select', f).value, text, month: +$('[name=mo]', f).value || null };
    (S.fb[id] = S.fb[id] || []).push(tip);
    // 팁 공개에 동의했으면 다른 선생님도 보도록 공유 DB에 올림 (로그인했을 때만)
    const tt = items.find(x => x.id === id);
    if (S.consent.fb && window.cloudShareTip && tt) window.cloudShareTip({ taskId: id, duty: DUTIES[tt.duty].name, type: tip.type, text, month: tip.month });
    save(); render(); $(`#tips-${id}`)?.classList.remove('hidden'); toast('다음 담당자에게 전달될 팁을 남겼어요');
  });
  $('#resetMenu')?.addEventListener('click', () => resetModal(withData, items));
  $$('[data-del]').forEach(b => b.onclick = () => {
    const [k, id] = b.dataset.del.split('|'), t = mineOf(k).find(t => t.id === id);
    snapshot(`‘${t.title}’ 삭제`); S.mine[k] = S.mine[k].filter(t => t.id !== id); save(); render(); toast('카드를 지웠어요', true);
  });
  $$('[data-edit]').forEach(b => b.onclick = () => { EDIT_ID = b.dataset.edit.split('|')[1]; render(); $(`[data-card="${EDIT_ID}"] input`)?.focus(); });
  $$('[data-editform]').forEach(f => {
    f.onsubmit = e => {
      e.preventDefault();
      const [k, id] = f.dataset.editform.split('|'), t = mineOf(k).find(t => t.id === id);
      const title = $('[name=title]', f).value.trim(); if (!title) return toast('업무명을 입력해 주세요');
      snapshot(`‘${t.title}’ 수정`);
      Object.assign(t, { title, m: +$('[name=m]', f).value, week: $('[name=week]', f).value, summary: $('[name=summary]', f).value.trim() });
      EDIT_ID = null; save(); render(); toast(t.m !== S.month ? `${t.m}월로 옮겼어요` : '고쳤어요', true);
    };
    $('[data-cancel]', f).onclick = () => { EDIT_ID = null; render(); };
    f.onkeydown = e => { if (e.key === 'Escape') { EDIT_ID = null; render(); } };
  });
  $('#addCard')?.addEventListener('click', () => addCardModal(withData[0]));
}

function taskCard(t, showDuty) {
  const key = `${t.duty}|${t.id}`;
  if (EDIT_ID === t.id) return `
  <article class="box tcard editing" data-card="${t.id}">
    <form data-editform="${key}" class="editform">
      <label class="flabel">업무명</label>
      <input class="input" name="title" value="${esc(t.title)}">
      <div class="grid2">
        <div><label class="flabel">달</label><select class="input" name="m">${[...Array(12)].map((_, i) => `<option value="${i + 1}" ${t.m === i + 1 ? 'selected' : ''}>${i + 1}월</option>`).join('')}</select></div>
        <div><label class="flabel">주차</label><select class="input" name="week">${['1주', '2주', '3주', '4주', '2~3주'].map(w => `<option ${t.week === w ? 'selected' : ''}>${w}</option>`).join('')}</select></div>
      </div>
      <label class="flabel">설명 · 처리 순서</label>
      <textarea class="input" name="summary" rows="3">${esc(t.summary)}</textarea>
      <div class="row" style="margin-top:4px"><span class="muted" style="font-size:12px">Esc 취소</span><span class="grow"></span><button type="button" class="btn sm" data-cancel>취소</button><button class="btn sm primary">저장</button></div>
    </form>
  </article>`;
  const tips = [...t.tips, ...(S.fb[t.id] || []), ...(window.SHARED.tips[t.id] || [])];
  const moves = tips.filter(x => x.month && x.month !== t.m);
  const sum = tips.length >= 2 && moves.length >= 2 && moves.every(x => x.month === moves[0].month)
    ? `팁 요약: 선배 ${tips.length}명 중 ${moves.length}명이 <b>${moves[0].month}월</b>로 옮기는 걸 추천했어요`
    : '';
  const done = !!S.checks[t.id];
  return `
  <article class="box tcard ${done ? 'done' : ''}" data-card="${t.id}">
    <div class="card-tools">
      <button class="tool" data-edit="${key}" title="고치기" aria-label="고치기">✎</button>
      <button class="tool del" data-del="${key}" title="지우기 (Ctrl+Z로 되돌리기)" aria-label="지우기">✕</button>
    </div>
    <div class="top">
      <button class="check" data-check="${t.id}" aria-label="완료 체크">${done ? '✓' : ''}</button>
      <div class="grow">
        <div class="row" style="gap:6px;margin-bottom:4px"><span class="tag" style="background:${MONTH_COLORS[t.m - 1]}">${t.m}월 ${esc(t.week)}</span>${showDuty ? `<span class="duty-chip">${esc(DUTIES[t.duty].name)}</span>` : ''}${t.custom ? `<span class="duty-chip" style="background:var(--yellow)">${t.fromMsg ? '메시지에서' : '직접 추가'}</span>` : ''}${t.quick ? '<span class="duty-chip" style="background:var(--gold-l);color:#8a6a2f">제목 기반</span>' : ''}${t.shared ? '<span class="duty-chip">다른 선생님 공유</span>' : ''}<span class="stamp">완료</span></div>
        <div class="ttl">${esc(t.title)}</div>
      </div>
    </div>
    <div style="font-size:14px">${esc(t.summary)}</div>
    ${t.custom ? '' : t.quick ? `<div class="receipt" style="cursor:default"><span class="grow">${esc(docLabel(t))}</span><b data-go="upload" style="cursor:pointer">공문 올려 자세히 ›</b></div>`
      : t.org === 'upload' ? `<button class="receipt" data-doc="${t.id}" title="근거 문장 보기"><span class="grow">${esc(docLabel(t))}</span><b>근거 보기 ›</b></button>`
      : `<div class="receipt" style="cursor:default"><span class="grow">${esc(docLabel(t))}</span><b data-go="upload" style="cursor:pointer">내 공문으로 바꾸기 ›</b></div>`}
    <button class="tips-btn" data-tips="${t.id}"><span>선배 팁 ${tips.length}개</span><span>${tips.length ? '펼치기 ▾' : '첫 팁 남기기 ▾'}</span></button>
    <div class="tips hidden" id="tips-${t.id}">
      ${sum ? `<div class="ai-sum">${sum}</div>` : ''}
      ${tips.map(x => `<div class="tip"><div class="who">${esc(x.who)}</div><span class="type">${esc(x.type)}</span>${esc(x.text)}${x.month ? ` <b>→ ${x.month}월 추천</b>` : ''}</div>`).join('')}
      <form class="addtip" data-tipform="${t.id}">
        <div class="row" style="gap:6px;margin-bottom:6px">
          <select class="input" style="width:auto;padding:6px 10px;border-width:2px"><option>시기 조정</option><option>방법 개선</option><option>주의</option><option>꿀팁</option></select>
          <select class="input" name="mo" style="width:auto;padding:6px 10px;border-width:2px"><option value="">추천 시기(선택)</option>${[...Array(12)].map((_, i) => `<option value="${i + 1}">${i + 1}월</option>`).join('')}</select>
        </div>
        <textarea class="input" placeholder="올해 해보니 이랬어요. 내년엔 이렇게 하면 더 좋을 것 같아요… (사람이 아닌 ‘업무’에 대해 적어주세요)"></textarea>
        <button class="btn sm" style="margin-top:6px;background:var(--gold)">다음 담당자에게 남기기</button>
      </form>
    </div>
    <div class="card-actions"><button class="btn sm" data-ask="${t.id}">AI에게 이 업무 물어보기</button></div>
  </article>`;
}

// 공문으로 만든 카드의 근거: 원문 전체가 아니라, 분석할 때 찾은 근거 문장 한 줄만 저장돼 있음
function docModal(t) {
  modal(`
    <span class="sticker" style="background:var(--sky)">근거 문장</span>
    <h2 style="margin-top:12px">${esc(t.title)}</h2>
    <div class="box" style="margin:16px 0;padding:14px;box-shadow:none;font-size:14px;background:var(--cream)">
      <div>문서 · ${esc(docLabel(t))}${t.shared ? ' · 다른 선생님이 공유' : ''}</div>
      <div style="margin-top:4px">처리 순서 · ${esc(t.summary)}</div>
    </div>
    <div class="doctext">${t.evidence ? `<mark class="ev">${esc(t.evidence)}</mark>` : '근거 문장이 저장되지 않은 카드예요.'}</div>
    <p class="muted" style="font-size:13px;margin-top:12px">원본 공문은 저장하지 않아요. <b>근거 문장 한 줄과 업무 카드</b>만 남아요. 일정이 다르면 카드의 ✎로 고쳐 주세요.</p>
    <div class="row"><span class="grow"></span><button class="btn" data-close>닫기</button></div>`);
}

// AI에게 이 업무 물어보기 (업무 이름·설명과 질문만 보냄)
function askModal(t) {
  const duty = DUTIES[t.duty]?.name || '';
  modal(`
    <span class="sticker">AI에게 물어보기</span>
    <h2 style="margin-top:12px">${esc(t.title)}</h2>
    <p class="muted" style="margin:6px 0 12px">${t.m}월 · ${esc(t.summary)}</p>
    <div class="row" style="gap:6px;margin-bottom:8px">${['처음 하는데 무엇부터 준비하나요?', '자주 하는 실수는?', '누구와 협의해야 하나요?'].map(q => `<button class="chip" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>
    <textarea class="input" id="askQ" rows="3" placeholder="궁금한 점을 적어 주세요 (이름·학교명은 적지 마세요)"></textarea>
    <div class="ai-answer hidden" id="askA"></div>
    <p class="muted" style="font-size:12px;margin:8px 0 0">AI 답변은 참고용이에요. 정확한 기한과 방법은 교육청 공문·지침에서 확인하세요.</p>
    <div class="row" style="margin-top:12px"><span class="grow"></span><button class="btn" data-close>닫기</button><button class="btn primary" id="askGo">물어보기</button></div>`,
  m => {
    $$('[data-q]', m).forEach(b => b.onclick = () => { $('#askQ', m).value = b.dataset.q; });
    $('#askGo', m).onclick = async () => {
      const q = $('#askQ', m).value.trim(); if (!q) return toast('질문을 적어 주세요');
      const b = $('#askGo', m), a = $('#askA', m);
      b.disabled = true; b.textContent = '답을 찾는 중…';
      try {
        const data = await aiCall('ask', { duty, task: { title: t.title, summary: t.summary, m: t.m }, question: maskPII(q).text }, 30000);
        a.textContent = data.answer || '답을 받지 못했어요';
      } catch (e) { a.textContent = e.code === 'off' ? 'AI에 연결할 수 없어요. 인터넷 주소(https)로 접속했는지 확인해 주세요.' : e.code === 'quota' ? 'AI 무료 사용 한도를 넘었어요. 1분쯤 뒤 다시 물어봐 주세요.' : 'AI가 답하지 못했어요. 잠시 뒤 다시 해 보세요.'; }
      a.classList.remove('hidden'); b.disabled = false; b.textContent = '다시 물어보기';
    };
  });
}

// 로드맵 초기화: 지울 범위를 고르고, 앱 전체 초기화 말고는 Ctrl+Z로 되돌릴 수 있음
function resetModal(keys, items) {
  const names = keys.map(k => DUTIES[k].name).join(' + ');
  const ids = new Set(items.map(t => t.id));
  const nChecks = Object.keys(S.checks).filter(id => ids.has(id) && S.checks[id]).length;
  const nMine = keys.filter(k => S.mine[k]).length;
  const nUp = keys.reduce((n, k) => n + ((S.uploads[k] || {}).tasks || []).length, 0);
  const nFb = Object.keys(S.fb).filter(id => ids.has(id)).reduce((n, id) => n + S.fb[id].length, 0);
  const opts = [
    ['checks', '완료 체크만 지우기', `체크한 업무 ${nChecks}개를 모두 ‘안 함’으로. 새 학년도를 시작할 때 쓰세요.`, nChecks],
    ['mine', '내가 고친 내용 되돌리기', '✎·✕로 고치거나 지운 카드, 직접 추가한 카드를 처음 지도로 되돌려요.', nMine],
    ['uploads', '올린 공문으로 만든 카드 지우기', `공문·등록대장 제목으로 만든 카드 ${nUp}개를 지워요. 원래 있던 공유 지도는 남아요.`, nUp],
    ['all', '이 업무 지도 전부 초기화', `위 세 가지와 내가 남긴 선배 팁 ${nFb}개까지 모두 지워요.`, nChecks + nMine + nUp + nFb],
  ];
  modal(`
    <span class="sticker">초기화</span>
    <h2>${esc(names)} 지도에서 무엇을 지울까요?</h2>
    <div class="reset-list">${opts.map(([v, t, d, n], i) => `
      <label class="reset-opt ${n ? '' : 'off'}"><input type="radio" name="rs" value="${v}" ${n ? '' : 'disabled'} ${i === 0 && n ? 'checked' : ''}>
        <span><b>${t}</b><span class="muted">${d}</span></span></label>`).join('')}
    </div>
    <p class="muted" style="font-size:13px;margin:0">지운 뒤에도 <b>Ctrl+Z</b> 또는 알림의 ‘되돌리기’로 되살릴 수 있어요.</p>
    <div class="row" style="margin-top:18px"><button class="btn sm" id="wipeAll" style="border-color:var(--red);color:var(--red)">앱 전체를 처음 상태로…</button><span class="grow"></span><button class="btn" data-close>취소</button><button class="btn primary" id="doReset">초기화</button></div>`,
  m => {
    $('#doReset', m).onclick = () => {
      const v = $('input[name=rs]:checked', m)?.value; if (!v) return toast('지울 항목을 골라주세요');
      const label = opts.find(o => o[0] === v)[1];
      snapshot(label);
      if (v === 'checks' || v === 'all') ids.forEach(id => delete S.checks[id]);
      if (v === 'mine' || v === 'uploads' || v === 'all') keys.forEach(k => delete S.mine[k]);
      if (v === 'uploads' || v === 'all') keys.forEach(k => delete S.uploads[k]);
      if (v === 'all') ids.forEach(id => delete S.fb[id]);
      EDIT_ID = null; S.month = null; save(); closeModal(); render(); toast(`${label} 완료`, true);
    };
    $('#wipeAll', m).onclick = () => {
      const b = $('#wipeAll', m);
      if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = '정말요? 소속·로드맵·마감 전부 지워져요 (되돌릴 수 없음) · 한 번 더 누르기'; return; }
      try { localStorage.removeItem(KEY); } catch {}
      location.reload();
    };
  });
}

function addCardModal(k) {
  modal(`
    <h2>업무 직접 추가</h2>
    <p class="muted">공문에는 없지만 우리 학교에서 하는 일을 지도에 추가해요.</p>
    <div class="field" style="margin-top:12px"><label>업무명</label><input class="input" id="nt" placeholder="예: 교과협의회 회의록 취합"></div>
    <div class="row" style="margin-top:12px">
      <div class="field grow"><label>월</label><select class="input" id="nm">${[...Array(12)].map((_, i) => `<option ${S.month === i + 1 ? 'selected' : ''} value="${i + 1}">${i + 1}월</option>`).join('')}</select></div>
      <div class="field grow"><label>주차</label><select class="input" id="nw"><option>1주</option><option>2주</option><option>3주</option><option>4주</option></select></div>
    </div>
    <div class="field" style="margin-top:12px"><label>메모</label><input class="input" id="ns" placeholder="간단한 설명"></div>
    <div class="row" style="margin-top:16px"><span class="grow"></span><button class="btn" data-close>취소</button><button class="btn primary" id="ok">추가</button></div>`,
  m => $('#ok', m).onclick = () => {
    const title = $('#nt', m).value.trim(); if (!title) return toast('업무명을 입력해 주세요');
    snapshot(`‘${title}’ 추가`);
    mineOf(k).push({ id: 'c' + Date.now(), m: +$('#nm', m).value, week: $('#nw', m).value, title, summary: $('#ns', m).value || '학교 자체 업무', custom: true, tips: [] });
    S.month = +$('#nm', m).value; save(); closeModal(); render(); toast('내 로드맵에 추가했어요', true);
  });
}

function viewEmpty() {
  const word = S.tags[S.tags.length - 1];
  $('#app').innerHTML = `
  <div class="box empty-state">
    
    <span class="sticker" style="background:var(--orange)">자료 없음</span>
    <h1 style="margin-top:14px;font-size:clamp(26px,4vw,40px)">‘${esc(S.tags.join(', '))}’ 업무 지도가 아직 없어요</h1>
    <p style="max-width:560px;margin:12px auto">아직 이 업무의 기본 일정이나 공유된 지도가 없어요.<br>가지고 계신 공문을 올려주시면 AI가 1년 로드맵을 그려드리고, <b>내년 담당자에게는 첫 번째 지도</b>가 됩니다.</p>
    <div class="row" style="justify-content:center;margin-top:18px">
      <button class="btn" id="reset">다른 키워드로 검색</button>
      <button class="btn primary" data-go="upload">내 공문 올려서 지도 만들기</button>
    </div>
    <div style="margin-top:28px"><p class="muted" style="font-size:13px">지금 지도가 있는 업무로 둘러보기</p>
      <div class="row" style="justify-content:center">${Object.keys(DUTIES).filter(hasData).map(k => `<button class="chip" data-try="${esc(DUTIES[k].aliases[0])}">${DUTIES[k].emoji} ${esc(DUTIES[k].name)}</button>`).join('')}</div></div>
  </div>`;
  $('#reset').onclick = () => { S.tags = []; go('home'); };
  $$('[data-try]').forEach(b => b.onclick = () => { S.tags = [b.dataset.try]; save(); openRoadmap(); });
}
