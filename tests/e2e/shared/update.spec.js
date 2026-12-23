// Kiểm tra cập nhật app: từ bản cũ lên bản đang có trong dist/, kể cả khi máy chủ cho trình duyệt giữ trang 10 phút (GitHub Pages).
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const { test, expect } = require('@playwright/test');
const pkg = require('../../../package.json');

const DIST = path.resolve(__dirname, '../../../dist');
const OLD = '0.0.1';
const PAGES = ['index.html', 'co-tuong/index.html', 'co-vua/index.html', 'co-vay/index.html'];
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.wasm': 'application/wasm' };

// "Bản cũ" giả lập: đổi số phiên bản trong mã nhúng, tính lại mã băm CSP trong trang và trong sw.js
function oldBuild() {
  const files = {};
  let sw = fs.readFileSync(path.join(DIST, 'sw.js'), 'utf8').replace(/const CACHE = '[^']+'/, "const CACHE = 'xq-" + OLD + "-cu'");
  const hashes = html => [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => 'sha256-' + crypto.createHash('sha256').update(m[1], 'utf8').digest('base64'));
  for (const p of PAGES) {
    const now = fs.readFileSync(path.join(DIST, p), 'utf8');
    let old = now.split(pkg.version).join(OLD);
    const a = hashes(now), b = hashes(old);
    a.forEach((h, i) => { old = old.split(h).join(b[i]); sw = sw.split(h).join(b[i]); });
    files[p] = old;
  }
  files['sw.js'] = sw;
  return files;
}

// Máy chủ nhỏ: s.pages / s.sw chọn trả bản 'old' hay 'new', nên giả lập được cả lúc máy chủ trung gian mới đổi một nửa
async function startServer() {
  const old = oldBuild(), s = { pages: 'old', sw: 'old' };
  const srv = http.createServer((q, res) => {
    let p = new URL(q.url, 'http://x').pathname.slice(1);
    if (p === '' || p.endsWith('/')) p += 'index.html';
    const file = path.join(DIST, path.normalize(p)), kind = p === 'sw.js' ? s.sw : s.pages;
    if (!file.startsWith(DIST) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'max-age=600' });
    res.end(kind === 'old' && old[p] ? old[p] : fs.readFileSync(file));
  });
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
  s.url = 'http://127.0.0.1:' + srv.address().port + '/co-tuong/';
  s.close = () => new Promise(ok => { srv.closeAllConnections(); srv.close(ok); });
  return s;
}

const ready = page => page.waitForFunction(() => window.crossOriginIsolated && window.__xq && window.__xq.Play && navigator.serviceWorker.controller, null, { timeout: 20_000 });
const version = page => page.evaluate(() => window.__xq.version);
// Hỏi bản mới và chờ lượt cài kết thúc hẳn: 'activated' (cài được) hoặc 'redundant' (bị huỷ)
const checkUpdate = page => page.evaluate(async () => {
  const r = await navigator.serviceWorker.getRegistration();
  // WebKit báo updatefound sau khi update() xong, có khi lúc đó worker đã cài xong và r.installing đã trống: bắt ở cả hai chỗ
  let watch;
  const done = new Promise(ok => {
    watch = w => {
      if (!w) return;
      const end = () => { if (w.state === 'activated' || w.state === 'redundant') ok(w.state); };
      w.addEventListener('statechange', end); end();
    };
  });
  r.addEventListener('updatefound', () => watch(r.installing), { once: true });
  await r.update().then(() => watch(r.installing), () => { /* cài hỏng */ });
  return done;
});

let server;
test.beforeEach(async () => { server = await startServer(); });
test.afterEach(async () => { await server.close(); });

test('có bản mới: báo khi rảnh, bấm Cập nhật thì chạy bản mới dù trình duyệt còn giữ trang cũ', async ({ page }) => {
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(server.url); await ready(page);
  expect(await version(page)).toBe(OLD);
  await expect(page.locator('#update')).toBeHidden();       // mở lần đầu: không báo nhầm

  // Đang đánh dở thì không báo
  await page.evaluate(() => { const P = window.__xq.Play; P.setMode('pvp'); P.started = true; P.screen = 'game'; P.newGame(); P.doMove(P.ctx.pos.parse('炮二平五'), true); });
  expect(await page.evaluate(() => window.__xq.Play.hasGame())).toBe(true);
  server.pages = server.sw = 'new';
  expect(await checkUpdate(page)).toBe('activated');
  await page.waitForTimeout(500);
  await expect(page.locator('#update')).toBeHidden();
  await page.evaluate(() => window.__xq.Play.goHome());
  await page.waitForTimeout(500);
  await expect(page.locator('#update')).toBeHidden();       // ván còn chờ "Tiếp tục": tải lại là mất ván
  await page.click('#home-resume-drop');
  await expect(page.locator('#update')).toBeVisible();

  await page.click('#update-go');
  await page.waitForFunction(v => window.__xq && window.__xq.version === v, pkg.version);
  await ready(page);
  await expect(page.locator('#update')).toBeHidden();
  await page.click('.mode[data-m="ai"]');                   // app bấm được
  await expect(page.locator('#ai-setup')).toBeVisible();
  expect(errors).toEqual([]);
});

test('máy chủ mới đổi một nửa (sw.js mới, trang còn cũ): giữ bản cũ chạy, đủ bản mới thì cập nhật được', async ({ page }) => {
  await page.goto(server.url); await ready(page);
  server.sw = 'new';
  expect(await checkUpdate(page)).toBe('redundant');
  // Lượt cài bản dở dang phải tự dọn bộ nhớ đệm của nó
  await expect.poll(() => page.evaluate(() => caches.keys())).toEqual(['xq-' + OLD + '-cu']);   // WebKit có lúc đang thử cài lại
  await page.reload(); await ready(page);
  expect(await version(page)).toBe(OLD);

  server.pages = 'new';
  expect(await checkUpdate(page)).toBe('activated');
  await expect(page.locator('#update')).toBeVisible();
  await page.click('#update-later');
  await expect(page.locator('#update')).toBeHidden();
  await page.reload(); await ready(page);
  expect(await version(page)).toBe(pkg.version);
});

test('mất mạng: tệp engine chưa tải thì báo lỗi, không nhận trang HTML thay thế', async ({ page, context }) => {
  await page.goto(server.url); await ready(page);
  await context.setOffline(true);
  const got = await page.evaluate(() => fetch('../engine/stockfish.wasm').then(r => r.headers.get('content-type'), () => 'lỗi mạng'));
  expect(got).toBe('lỗi mạng');
  await context.setOffline(false);
});
