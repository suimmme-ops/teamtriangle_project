// 한 장짜리 HTML 만들기 — node prototype/build.js
// prototype/index.html 의 CSS·JS 링크를 파일 내용으로 바꿔 끼워서 ../에듀루트_프로토타입.html 로 저장
const fs = require('fs'), path = require('path');
const d = __dirname, r = f => fs.readFileSync(path.join(d, f), 'utf8');
let h = r('index.html');
h = h.replace(/<link href="style\.css(\?[^"]*)?" rel="stylesheet">/, () => '<style>\n' + r('style.css') + '\n</style>');
h = h.replace(/<script src="(data|ai|app|flows|cloud)\.js(\?[^"]*)?"><\/script>/g, (_, f) => '<script>\n' + r(f + '.js') + '\n</script>');
if (/src="(data|ai|app|flows|cloud)\.js|href="style\.css/.test(h)) throw new Error('bundle failed');
fs.writeFileSync(path.join(d, '..', '에듀루트_프로토타입.html'), h);
fs.writeFileSync(path.join(d, 'edu-route.html'), h);
console.log('bundle', Buffer.byteLength(h), 'bytes');
