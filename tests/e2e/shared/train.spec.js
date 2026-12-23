// [DÙNG CHUNG] Ôn tập theo lịch và bài hằng ngày (src/shared/app/48-train.js) trên cả ba loại cờ.
'use strict';
const { test, expect } = require('@playwright/test');

const APPS = [['co-tuong', '__xq', 'xq_'], ['co-vua', '__xc', 'xc_'], ['co-vay', '__xv', 'xv_']];

async function open(page, dir, dbg) {
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto(dir + '/index.html');
  await page.waitForFunction(d => window.crossOriginIsolated === true && window[d] && window[d].Train, dbg, { timeout: 20_000 });
  // Bộ giải dùng trong bài kiểm tra: tự đi nước đúng cho bài đang mở ở tab puz hoặc tac
  await page.evaluate(d => {
    const A = window[d];
    window.T = A.Train; window.day = A.Train.today(); A.Train.today = () => window.day;
    window.tab = () => ['puz', 'tac'].find(t => !document.querySelector('#v-' + t)?.hidden && document.querySelector('#v-' + t));
    window.cur = () => (window.tab() === 'tac' ? A.Tac : A.Puz);
    window.solve = async () => {
      const M = window.cur();
      for (let i = 0; i < 400 && !M.solved; i++) {
        if (!M.busy) {
          if (d === '__xv') M.play(M.goodMoves()[0]);
          else if (d === '__xc') M.attempt(M.ctx.pos.parse((M.cur.sol || [M.cur.best])[M.k]));
          else M.attempt(M === A.Tac ? M.ctx.pos.legalMoves().find(x => window.XQ.mvStr(x) === M.cur.best) : window.XQ.mateFirstMoves(M.ctx.pos, M.remaining)[0]);
        }
        await new Promise(r => setTimeout(r, 25));
      }
      return M.solved;
    };
  }, dbg);
  return errors;
}

for (const [dir, dbg, store] of APPS) {
  test(dir + ': bài hằng ngày mở từ trang chủ, xong cả ba thì tính chuỗi ngày', async ({ page }) => {
    const errors = await open(page, dir, dbg);
    const refs = await page.evaluate(() => window.T.dailyRefs(window.day));
    expect(new Set(refs).size).toBe(3);
    await page.evaluate(([k]) => localStorage.setItem(k, JSON.stringify({ day: window.day - 1, done: [], days: [window.day - 2, window.day - 1] })), [store + 'daily']);
    await page.click('#td-daily');
    for (const ref of refs) {
      expect(await page.evaluate(() => window.cur().ref())).toBe(ref);
      expect(await page.evaluate(() => window.solve())).toBe(true);
      await page.click('#' + ref.slice(0, 3) + '-next');
    }
    await expect(page.locator('#play-home')).toBeVisible();
    await expect(page.locator('#td-daily-s')).toHaveText('Đã xong hôm nay · chuỗi 3 ngày');
    // Hôm sau: ba bài khác, chuỗi vẫn còn; nghỉ một ngày thì mất chuỗi
    const next = await page.evaluate(() => { window.day++; window.T.render(); return window.T.dailyRefs(window.day); });
    expect(next.filter(r => refs.includes(r))).toEqual([]);
    await expect(page.locator('#td-daily-s')).toHaveText('Xong 0/3 bài · chuỗi 3 ngày');
    await page.evaluate(() => { window.day++; window.T.render(); });
    await expect(page.locator('#td-daily-s')).toHaveText('Xong 0/3 bài');
    expect(errors).toEqual([]);
  });

  test(dir + ': bài làm sai quay lại sau 1, 3, 7 ngày rồi được coi là thuộc', async ({ page }) => {
    const errors = await open(page, dir, dbg);
    await expect(page.locator('#td-review-s')).toHaveText('Chưa có bài cần ôn');
    // Xem gợi ý rồi mới giải: vào lịch ôn, hẹn ngày mai; làm lại đúng ngay trong ngày thì lịch không đổi
    const ref = await page.evaluate(d => { const A = window[d]; A.showTab('puz'); A.Puz.open(PUZZLES[0].id); return A.Puz.ref(); }, dbg);
    await page.click('#puz-hint');
    expect(await page.evaluate(() => window.solve())).toBe(true);
    await expect(page.locator('#puz-status')).toContainText('vào ngày mai');
    await page.click('#puz-reset');
    await page.evaluate(() => window.solve());
    const entry = () => page.evaluate(r => { const e = window.T.review()[r]; return e ? [e.s, e.d - window.day] : null; }, ref);
    expect(await entry()).toEqual([0, 1]);
    for (const [wait, want] of [[1, [1, 3]], [3, [2, 7]], [7, null]]) {
      await page.evaluate(([d, n]) => { window.day += n - 1; window[d].showTab('play'); window[d].Play.goHome(); }, [dbg, wait]);
      await expect(page.locator('#td-review-s')).toHaveText('Chưa đến hạn · 1 bài đang chờ');
      await page.evaluate(d => { window.day++; window[d].Play.goHome(); }, dbg);
      await expect(page.locator('#td-review-s')).toHaveText('1 bài đến hạn');
      await page.click('#td-review');
      expect(await page.evaluate(() => window.cur().ref())).toBe(ref);
      expect(await page.evaluate(() => window.solve())).toBe(true);
      expect(await entry()).toEqual(want);
      await page.click('#puz-next');
      await expect(page.locator('#play-home')).toBeVisible();
    }
    await expect(page.locator('#td-review-s')).toHaveText('Chưa có bài cần ôn');
    expect(errors).toEqual([]);
  });
}

test('dữ liệu hỏng hoặc bị sửa: app vẫn chạy, tệp sao lưu sai dạng bị từ chối', async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem('xq_review', '{"puz:1":{"s":9,"d":"x"}}'); localStorage.setItem('xq_daily', '[1,2]'); });
  const errors = await open(page, 'co-tuong', '__xq');
  await expect(page.locator('#td-review-s')).toHaveText('Chưa có bài cần ôn');
  await expect(page.locator('#td-daily-s')).toHaveText('Xong 0/3 bài');
  const clean = data => page.evaluate(d => { const r = window.__xq.Backup.clean({ app: 'co-tuong-luyen-tap', version: '2.5.0', exportedAt: new Date().toISOString(), data: d }); return r && Object.keys(r.data); }, data);
  expect(await clean({ review: '{"puz:1":{"s":1,"d":20000},"tac:mabc_3":{"s":0,"d":20001}}', daily: '{"day":20000,"done":["puz:1"],"days":[19999]}' })).toEqual(['review', 'daily']);
  expect(await clean({ review: '{"puz:1":{"s":9,"d":20000}}' })).toBeNull();
  expect(await clean({ daily: '{"day":20000,"done":[],"days":["a"]}' })).toBeNull();
  expect(errors).toEqual([]);
});

for (const [dir, dbg] of APPS.slice(0, 2)) {
  test(dir + ': "Lỗi của bạn" theo lịch ôn, thế đã thuộc từ bản cũ giữ nguyên', async ({ page }) => {
    await open(page, dir, dbg);
    const r = await page.evaluate(async d => {
      const A = window[d], t = TACTICS[0], best = t.best || t.sol[0];
      const mk = (id, ok) => ({ id, fen: t.fen, side: t.side, best, accept: [best], pv: [best], sol: d === '__xq' ? t.sol : undefined, played: '', loss: 300, t: Date.now(), ok });
      A.Tac.mine = [mk('mcu_1', 2), mk('mmoi_1', 0)]; A.Store.set('mine', A.Tac.mine);
      const seen = [window.T.due()];
      for (const n of [0, 3, 7]) {
        window.day += n; seen.push(window.T.due()); window.T.start(window.T.due(), 'review'); await window.solve(); seen.push(A.Tac.mine.map(x => x.ok));
        A.Tac.next();
      }
      return { seen, due: window.T.due() };
    }, dbg);
    expect(r).toEqual({ seen: [['tac:mmoi_1'], ['tac:mmoi_1'], [2, 1], ['tac:mmoi_1'], [2, 1], ['tac:mmoi_1'], [2, 2]], due: [] });
  });

  test(dir + ': xong lượt sinh tồn, mở bài lẻ thì bàn cờ vẫn bấm được', async ({ page }) => {
    await open(page, dir, dbg);
    await page.evaluate(d => { const A = window[d]; A.showTab('tac'); A.Tac.startMode('surv'); A.Tac.endSession('Kết thúc!'); }, dbg);
    await page.click('#tac-back');
    await page.locator('#tac-grid .pz').first().click();
    expect(await page.evaluate(() => window.solve())).toBe(true);
  });
}
