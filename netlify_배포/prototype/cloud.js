/* =========================================================
   에듀-루트 — Firebase 연결 (로그인 · 클라우드 저장 · 공유 · 구글 캘린더)
   compat SDK(일반 script)로 불러와 app.js·flows.js와 같은 전역에서 동작
   ========================================================= */
(() => {
  if (!window.firebase) { console.warn('Firebase SDK를 불러오지 못했어요. 로그인 없이 이 브라우저에만 저장합니다.'); return; }

  // 웹 앱 설정값: 브라우저에 공개되는 값이라 비밀이 아님 (접근 제어는 Firestore 보안 규칙이 담당)
  firebase.initializeApp({
    apiKey: 'AIzaSyDjoQKWIN78pfRrzyhNWO3uDuP8_o06HIM',
    authDomain: 'edu-route-79a16.firebaseapp.com',
    projectId: 'edu-route-79a16',
    storageBucket: 'edu-route-79a16.firebasestorage.app',
    messagingSenderId: '1061957055954',
    appId: '1:1061957055954:web:4e5bc2e4c6fac26ab0840b'
  });
  const auth = firebase.auth(), db = firebase.firestore();
  const CAL_SCOPE = 'https://www.googleapis.com/auth/calendar.events';
  const provider = () => { const p = new firebase.auth.GoogleAuthProvider(); p.addScope(CAL_SCOPE); p.setCustomParameters({ prompt: 'select_account' }); return p; };

  // 클라우드에 남길 상태 (화면 위치 같은 일시적 값은 빼고)
  const KEEP = ['profile', 'consent', 'tags', 'checks', 'fb', 'mine', 'uploads', 'deadlines', 'startFeb', 'msgToMap'];
  const pick = () => Object.fromEntries(KEEP.filter(k => S[k] !== undefined).map(k => [k, S[k]]));
  // 구글 캘린더 권한 토큰: 로그인 때 받으며 1시간 유효, 새로고침하면 사라져 다시 받음
  let calToken = null, calTokenAt = 0;
  let user = null, loading = false, timer = null;

  /* ---------- 헤더의 로그인 버튼 ---------- */
  function paintAuth() {
    const el = document.getElementById('authBtn'); if (!el) return;
    if (user) { el.textContent = `${user.displayName || '내 계정'} · 로그아웃`; el.title = user.email || ''; el.classList.add('is-in'); }
    else { el.textContent = 'Google로 로그인'; el.title = '로그인은 선택이에요. 로그인하면 구글 캘린더 자동 등록, 어느 기기에서든 이어 쓰기, 다른 선생님이 공유한 지도·팁 보기가 돼요'; el.classList.remove('is-in'); }
  }
  async function signIn() {
    try {
      const r = await auth.signInWithPopup(provider());
      if (r.credential && r.credential.accessToken) { calToken = r.credential.accessToken; calTokenAt = Date.now(); }
    } catch (e) { reportAuthError(e); }
  }
  function reportAuthError(e) {
    console.error(e);
    const msg = {
      'auth/popup-closed-by-user': '로그인 창을 닫았어요',
      'auth/popup-blocked': '브라우저가 로그인 창을 막았어요. 팝업을 허용해 주세요',
      'auth/unauthorized-domain': '이 주소는 로그인이 허용되지 않았어요 (Firebase 콘솔 › Authentication › 승인된 도메인)',
      'auth/operation-not-allowed': 'Firebase 콘솔에서 Google 로그인을 켜 주세요',
      'auth/configuration-not-found': 'Firebase 콘솔에서 Authentication을 시작해 주세요'
    }[e.code] || `로그인하지 못했어요 (${e.code || e.message})`;
    toast(msg);
  }
  document.addEventListener('click', e => {
    if (!e.target.closest('#authBtn')) return;
    e.preventDefault();
    if (document.getElementById('loginTip')) closeTip();
    if (user) auth.signOut().then(() => { calToken = null; toast('로그아웃했어요. 이 브라우저에 저장된 내용은 그대로예요'); });
    else signIn();
  });

  /* ---------- 로그인 상태가 바뀌면: 클라우드 내용 불러오기 / 처음이면 올리기 ---------- */
  /* ---------- 접속하면 로그인 버튼 아래에 말풍선: 로그인하면 되는 것 (✕로 닫으면 이번 접속 동안 안 보임) ---------- */
  const TIP_KEY = 'eduroute.loginTip';
  function placeTip() {
    const tip = document.getElementById('loginTip'), btn = document.getElementById('authBtn'); if (!tip || !btn) return;
    const r = btn.getBoundingClientRect(), w = tip.offsetWidth;
    const left = Math.max(12, Math.min(r.left + r.width / 2 - w / 2, window.innerWidth - w - 12));
    tip.style.top = `${r.bottom + window.scrollY + 12}px`; tip.style.left = `${left}px`;
    tip.style.setProperty('--arrow', `${r.left + r.width / 2 - left}px`);
  }
  function closeTip() { document.getElementById('loginTip')?.remove(); try { sessionStorage.setItem(TIP_KEY, '1'); } catch {} }
  function showTip() {
    try { if (sessionStorage.getItem(TIP_KEY)) return; } catch {}
    if (document.getElementById('loginTip')) return;
    const tip = document.createElement('div');
    tip.id = 'loginTip'; tip.className = 'login-tip'; tip.setAttribute('role', 'dialog'); tip.setAttribute('aria-label', '로그인 안내');
    tip.innerHTML = `<button class="login-tip-x" type="button" aria-label="닫기">✕</button>
      <b>로그인은 선택이에요</b>
      <p>로그인하지 않아도 모든 분석 기능을 쓸 수 있어요. 로그인하면 이런 게 더 돼요.</p>
      <ul><li><b>구글 캘린더 자동 등록</b> · 마감일과 알림이 휴대폰으로</li><li><b>어느 기기에서든 이어 쓰기</b> · 학교 PC와 집 PC가 같은 지도</li><li><b>다른 선생님의 지도·팁 보기</b> · 먼저 해 본 선생님이 공유한 카드</li></ul>`;
    document.body.appendChild(tip);
    tip.querySelector('.login-tip-x').onclick = closeTip;
    placeTip();
  }
  window.addEventListener('resize', placeTip);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') document.getElementById('loginTip') && closeTip(); });

  auth.onAuthStateChanged(async u => {
    user = u; paintAuth();
    if (!u) { showTip(); return; }
    document.getElementById('loginTip')?.remove();
    loading = true;
    try {
      const ref = db.collection('users').doc(u.uid), snap = await ref.get();
      if (snap.exists && snap.data().state) {
        Object.assign(S, snap.data().state);
        try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {}
        toast(`${u.displayName || ''}님의 저장된 로드맵을 불러왔어요`);
      } else {
        await ref.set({ state: pick(), updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
        toast('이 브라우저의 내용을 내 계정에 저장했어요. 이제 어느 기기에서든 이어서 쓸 수 있어요');
      }
    } catch (e) { cloudError(e); }
    loading = false;
    if (S.profile && S.view === 'onboard') S.view = 'home';
    render();
  });
  function cloudError(e) {
    console.error(e);
    if (e.code === 'permission-denied') toast('클라우드에 저장할 권한이 없어요 (Firestore 보안 규칙을 확인해 주세요)');
    else if (/not.*(exist|found)|has not been used|disabled/i.test(e.message || '')) toast('Firestore 데이터베이스가 아직 준비되지 않았어요');
    else toast('클라우드에 연결하지 못했어요. 이 브라우저에는 저장돼 있어요');
  }

  /* ---------- 저장: save() 때마다 0.8초 모아서 한 번 ---------- */
  window.cloudSave = () => {
    if (!user || loading) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      db.collection('users').doc(user.uid).set({ state: pick(), updatedAt: firebase.firestore.FieldValue.serverTimestamp() }).catch(cloudError);
    }, 800);
  };

  /* ---------- 공유: 선배 팁 · 공개 공문 업무 카드 ---------- */
  const yearLabel = () => `${new Date().getFullYear()} · ${(S.profile && S.profile.level || '').replace('학교', '')} 담당자`;
  window.cloudShareTip = tip => {
    if (!user) return;
    db.collection('tips').add({ ...tip, text: maskSchool(tip.text), who: yearLabel(), uid: user.uid, createdAt: firebase.firestore.FieldValue.serverTimestamp() })
      .then(() => toast('팁을 다음 담당자들과 공유했어요')).catch(cloudError);
  };
  // 공개 공문으로 만든 카드만 받음 (flows.js에서 걸러서 넘김)
  // 공유 전에 학교를 알아볼 수 있는 정보 지우기: 학교명 → ○○학교, 학교 공문번호는 빼고 교육청·교육부 번호만 남김
  const maskSchool = s => String(s || '').replace(/[가-힣A-Za-z]{1,12}(초등학교|중학교|고등학교|특수학교|학교)/g, '○○학교').replace(/(([가-힣]{1,10})(초|중|고))/g, '(○○$2)');
  const safeNo = n => /(교육청|교육지원청|교육부)/.test(String(n || '').split('-')[0]) ? n : '';
  window.cloudShareCards = (dutyName, cards) => {
    if (!user || !cards.length) return Promise.resolve(0);
    const batch = db.batch();
    cards.forEach(c => batch.set(db.collection('cards').doc(), {
      duty: dutyName, title: maskSchool(c.title), m: c.m, week: c.week, summary: maskSchool(c.summary), docNo: safeNo(c.docNo), date: c.date, evidence: maskSchool(c.evidence),
      level: (S.profile && S.profile.level) || '', sido: (S.profile && S.profile.sido) || '', uid: user.uid,
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    }));
    return batch.commit().then(() => cards.length).catch(e => { cloudError(e); return 0; });
  };
  // 로드맵을 그릴 때 그 업무의 공유 카드·팁을 불러옴 (업무마다 1분에 한 번)
  const fetchedAt = {};
  window.cloudLoadShared = dutyNames => {
    if (!user) return;
    const need = dutyNames.filter(n => !fetchedAt[n] || Date.now() - fetchedAt[n] > 60000).slice(0, 10);
    if (!need.length) return;
    need.forEach(n => fetchedAt[n] = Date.now());
    Promise.all([
      db.collection('cards').where('duty', 'in', need).limit(200).get(),
      db.collection('tips').where('duty', 'in', need).limit(300).get()
    ]).then(([cs, ts]) => {
      let changed = false;
      need.forEach(n => { SHARED.cards[n] = []; });
      cs.forEach(d => {
        const c = d.data(); if (c.uid === user.uid) return;   // 내 카드는 이미 내 로드맵에 있음
        SHARED.cards[c.duty].push({ id: 's_' + d.id, m: c.m, week: c.week, title: c.title, summary: c.summary, org: 'upload', docNo: c.docNo, date: c.date, evidence: c.evidence, tips: [], shared: true });
        changed = true;
      });
      const tips = {};
      ts.forEach(d => { const t = d.data(); if (t.uid === user.uid) return; (tips[t.taskId] = tips[t.taskId] || []).push({ who: t.who, type: t.type, text: t.text, month: t.month || null }); changed = true; });
      Object.assign(SHARED.tips, tips);
      if (changed && S.view === 'roadmap') render();
    }).catch(cloudError);
  };

  /* ---------- 구글 캘린더 자동 등록 ---------- */
  // 클릭 이벤트 안에서 바로 불러야 함 (토큰이 없으면 로그인 창이 열려야 해서)
  async function calendarToken() {
    if (calToken && Date.now() - calTokenAt < 50 * 60 * 1000) return calToken;
    const r = user ? await user.reauthenticateWithPopup(provider()) : await auth.signInWithPopup(provider());
    if (!r.credential || !r.credential.accessToken) throw new Error('no-token');
    calToken = r.credential.accessToken; calTokenAt = Date.now();
    return calToken;
  }
  // 마감 일정(시간이 없으면 오전 9시, 30분짜리), 알림: 3일 전 · 1일 전 · 1시간 전
  const endOf = it => { const [h, m] = (it.time || '09:00').split(':').map(Number); const t = h * 60 + m + 30; const hh = Math.min(23, Math.floor(t / 60)), mm = t >= 24 * 60 ? 59 : t % 60; return `${it.date}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00`; };
  window.cloudAddEvents = async items => {
    let token;
    try { token = await calendarToken(); } catch (e) { if (e.code) reportAuthError(e); return { ok: 0, fail: items.length, auth: false }; }
    let ok = 0, fail = 0;
    for (const it of items) {
      try {
        const res = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
          method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            summary: `[마감] ${it.title}`,
            description: '에듀-루트에서 등록한 업무 마감입니다.',
            start: { dateTime: `${it.date}T${it.time || '09:00'}:00`, timeZone: 'Asia/Seoul' },
            end: { dateTime: endOf(it), timeZone: 'Asia/Seoul' },
            reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 4320 }, { method: 'popup', minutes: 1440 }, { method: 'popup', minutes: 60 }] }
          })
        });
        if (res.status === 401) { calToken = null; throw new Error('401'); }
        if (!res.ok) throw new Error(String(res.status));
        it.eventId = (await res.json()).id; ok++;
      } catch (e) {
        console.error('calendar', e); fail++;
        if (e.message === '403') toast('Google Cloud 콘솔에서 Calendar API를 켜고, 테스트 사용자에 이 계정을 넣어 주세요');
      }
    }
    return { ok, fail, auth: true };
  };
  window.cloudUser = () => user;
})();
