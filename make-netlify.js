// 넷리파이 배포 폴더(netlify_배포)를 다시 만드는 스크립트
// 사용법: 개발 폴더에서  node make-netlify.js   (또는 넷리파이_배포폴더_만들기.bat 더블클릭)
// 실제 화면에서 쓰이는 파일만 골라 담아요. 랜딩·프로토타입에 새 파일을 추가했다면 FILES에도 넣어 주세요.
const fs = require('fs'), path = require('path');
const ROOT = __dirname, OUT = path.join(ROOT, 'netlify_배포');
const FILES = [
  "landing/assets/backgrounds/backgrounds.css",
  "landing/assets/backgrounds/backgrounds.js",
  "landing/assets/icons/google-calendar.svg",
  "landing/assets/icons/icon.css",
  "landing/assets/layout/demo.css",
  "landing/assets/layout/layout.css",
  "landing/assets/layout/layout.js",
  "landing/assets/moments/cursor-spotlight/moment.css",
  "landing/assets/moments/cursor-spotlight/moment.js",
  "landing/assets/moments/lib.js",
  "landing/assets/moments/moments.js",
  "landing/assets/motion/motion.css",
  "landing/assets/motion/motion.js",
  "landing/assets/system.css",
  "landing/assets/system.js",
  "landing/assets/ui/base.css",
  "landing/assets/ui/cards.css",
  "landing/assets/ui/chat/fragment.css",
  "landing/assets/ui/chat/fragment.js",
  "landing/assets/ui/checklist/fragment.css",
  "landing/assets/ui/checklist/fragment.js",
  "landing/assets/ui/doc/fragment.css",
  "landing/assets/ui/doc/fragment.js",
  "landing/assets/ui/notify/fragment.css",
  "landing/assets/ui/notify/fragment.js",
  "landing/assets/ui/toggles/fragment.css",
  "landing/assets/ui/toggles/fragment.js",
  "landing/assets/ui/ui.js",
  "landing/assets/ui/window/fragment.css",
  "landing/assets/ui/window/fragment.js",
  "landing/favicon.svg",
  "landing/index.html",
  "api/analyze.js",
  "prototype/ai.js",
  "prototype/app.js",
  "prototype/cloud.js",
  "prototype/data.js",
  "prototype/flows.js",
  "prototype/google-calendar.svg",
  "prototype/index.html",
  "prototype/style.css",
  "landing/share.jpg"
];
fs.rmSync(OUT, { recursive: true, force: true });
let missing = [];
for (const f of FILES) {
  const s = path.join(ROOT, f), d = path.join(OUT, f);
  if (!fs.existsSync(s)) { missing.push(f); continue; }
  fs.mkdirSync(path.dirname(d), { recursive: true }); fs.copyFileSync(s, d);
}
fs.copyFileSync(path.join(ROOT, 'landing/favicon.svg'), path.join(OUT, 'favicon.svg'));
fs.writeFileSync(path.join(OUT, 'index.html'), [
  '<!DOCTYPE html>',
  '<html lang="ko"><head><meta charset="utf-8"><title>에듀-루트</title>',
  '<meta http-equiv="refresh" content="0; url=landing/">',
  '<link rel="icon" href="favicon.svg"></head>',
  '<body><a href="landing/">에듀-루트로 이동</a></body></html>', ''].join('\n'));
fs.writeFileSync(path.join(OUT, '_redirects'), '/    /landing/    302\n');
fs.writeFileSync(path.join(OUT, '_headers'), ['/prototype/*', '  Cache-Control: no-cache', '/landing/index.html', '  Cache-Control: no-cache', ''].join('\n'));
// Vercel: 이 폴더가 Root Directory. api/analyze.js가 서버 함수가 되고, AI 분석이 길어도 60초까지 기다림
fs.writeFileSync(path.join(OUT, 'vercel.json'), JSON.stringify({ functions: { 'api/analyze.js': { maxDuration: 60 } }, headers: [{ source: '/prototype/(.*)', headers: [{ key: 'Cache-Control', value: 'no-cache' }] }] }, null, 2) + '\n');
console.log('배포 폴더를 만들었어요 (' + (FILES.length - missing.length + 5) + '개 파일)');
if (missing.length) console.log('없는 파일:', missing.join(', '));
