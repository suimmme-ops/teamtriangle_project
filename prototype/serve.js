// 에듀-루트 로컬 서버 (Node 내장 모듈만 사용) — node serve.js
const http = require('http'), fs = require('fs'), path = require('path');
// ROOT·PORT는 환경변수로 바꿀 수 있음 (소개 페이지까지 함께 띄울 때: ROOT=개발 폴더, PORT=8766)
const ROOT = path.resolve(process.env.ROOT || __dirname), PORT = +process.env.PORT || 8765;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.glsl': 'text/plain; charset=utf-8'
};
const API = path.join(__dirname, '..', 'api', 'analyze.js');
function runApi(req, res) {
  let body = '';
  req.on('data', c => { body += c; if (body.length > 400000) req.destroy(); });
  req.on('end', async () => {
    res.json = o => { if (!res.headersSent) res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(o)); };
    try { req.body = body ? JSON.parse(body) : null; } catch { req.body = null; }
    try { await require(API)(req, res); } catch (e) { res.statusCode = 500; res.json({ ok: false, error: String(e.message || e) }); }
  });
}
http.createServer((req, res) => {
  if (req.url.split('?')[0] === '/api/analyze' && fs.existsSync(API)) return runApi(req, res);
  const p = path.normalize(decodeURIComponent(req.url.split('?')[0])).replace(/^([/\\])+/, '');
  let file = path.join(ROOT, p);
  if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  // 폴더 주소면 그 안의 index.html
  try { if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html'); } catch { /* 없는 파일은 아래에서 404 */ }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('파일을 찾을 수 없어요: ' + p); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(data);
  });
}).listen(PORT, () => console.log(`에듀-루트: http://localhost:${PORT}  (끝내려면 이 창을 닫으세요)`));
