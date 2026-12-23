// [DÙNG CHUNG] Điểm trình độ, bài hợp sức và trang Tiến bộ (src/shared/app/49-rate.js) trên cả ba loại cờ.
'use strict';
const { test, expect } = require('@playwright/test');

const APPS = [['co-tuong', '__xq', 'xq_'], ['co-vua', '__xc', 'xc_'], ['co-vay', '__xv', 'xv_']];

async function open(page, dir, dbg) {
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto(dir + '/index.html');
  await page.waitForFunction(d => window.crossOriginIsolated === true && window[d] && window[d].Rate, dbg, { timeout: 20_000 });
  await page.evaluate(d => {
    const A = window[d]; window.A = A; window.R = A.Rate; window.T = A.Train;
    window.day = A.Train.today(); A.Train.today = () => window.day;
    window.cur = () => (A.Tac && !document.querySelector('#v-tac').hidden ? A.Tac : A.Puz);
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
  test(dir + ': mỗi bài chỉ tính điểm một lần; đúng thì tăng, xem gợi ý thì giảm, làm lại không tính', async ({ page }) => {
    const errors = await open(page, dir, dbg);
    expect(await page.evaluate(() => [...window.R.levels()].every(x => Number.isInteger(x[1]) && x[1] >= 300 && x[1] <= 3000))).toBe(true);
    const [a, b] = await page.evaluate(() => PUZZLES.filter(p => p.n === 1).slice(0, 2).map(p => p.id));
    const go = id => page.evaluate(id => { window.A.showTab('puz'); window.A.Puz.open(id); }, id);
    const get = () => page.evaluate(() => window.R.get());
    await go(a); expect(await page.evaluate(() => window.solve())).toBe(true);
    const v1 = await get();
    expect(v1.n).toBe(1); expect(v1.r).toBeGreaterThan(900);
    await expect(page.locator('#puz-status')).toContainText('Điểm trình độ ' + v1.r + ' (+' + (v1.r - 900) + ')');
    await go(a); await page.evaluate(() => window.solve());
    expect(await get()).toEqual(v1);                       // bài đã giải
    await go(b); await page.click('#puz-hint');
    const v2 = await get();
    expect(v2.n).toBe(2); expect(v2.r).toBeLessThan(v1.r);
    await page.evaluate(() => window.solve());
    await go(b); await page.evaluate(() => window.solve());
    expect(await get()).toEqual(v2);                       // bài đã xem gợi ý, giải lại cũng không cộng
    expect(v2.days).toEqual([[await page.evaluate(() => window.day), v2.r, 2, 1]]);
    expect(errors).toEqual([]);
  });

  test(dir + ': lượt bài hợp sức có 10 bài mới, chọn quanh điểm hiện tại', async ({ page }) => {
    const errors = await open(page, dir, dbg);
    await page.click('#td-fit');
    const seen = [];
    for (let i = 0; i < 10; i++) {
      const s = await page.evaluate(() => { const M = window.cur(), ref = M.ref(); return { ref, gap: Math.abs(window.R.levels().get(ref) - (window.R.get().r - 110)), free: M.mode || 'free' }; });
      seen.push(s.ref); expect(s.gap).toBeLessThan(400); expect(s.free).toBe('free');
      // Xen kẽ sai, đúng (không giải thật từng nước để bài kiểm tra chạy nhanh)
      await page.evaluate(ok => { const r = window.cur().ref(); if (ok) window.T.solved(r); else window.T.miss(r); window.cur().next(); }, i % 2 === 0);
    }
    expect(new Set(seen).size).toBe(10);
    await expect(page.locator('#play-home')).toBeVisible();
    await expect(page.locator('#toast')).toContainText('Xong 10 bài. Điểm trình độ');
    const v = await page.evaluate(() => window.R.get());
    expect(v.n).toBe(10);
    await expect(page.locator('#td-fit-s')).toHaveText('Điểm ' + v.r);
    // Điểm rất thấp hay rất cao vẫn chọn được bài
    for (const r of [100, 3000]) expect(await page.evaluate(r => { window.A.Store.set('rate', { r, n: 5, days: [] }); return window.R.pick([]); }, r)).toMatch(/^(puz|tac):/);
    expect(errors).toEqual([]);
  });

  test(dir + ': trang Tiến bộ vẽ đúng khoảng ngày, chạm để xem từng ngày, sao lưu được', async ({ page }) => {
    const errors = await open(page, dir, dbg);
    await page.click('#td-prog');
    await expect(page.locator('#prog-sub')).toHaveText('Chưa có điểm');
    await expect(page.locator('#prog-chart')).toBeHidden();
    await page.evaluate(() => {
      const t = window.day;
      window.A.Store.set('rate', { r: 1100, n: 40, days: [[t - 60, 950, 20, 10], [t - 40, 1000, 10, 7], [t - 10, 1050, 5, 4], [t, 1100, 5, 5]] });
      window.A.showTab('prog');
    });
    await expect(page.locator('#prog-score')).toHaveText('1100');
    await expect(page.locator('#prog-sub')).toHaveText('+100 trong 30 ngày');
    await expect(page.locator('#prog-n')).toHaveText('10');
    await expect(page.locator('#prog-ok')).toHaveText('90%');
    const pts = () => page.locator('#prog-chart polyline').evaluate(e => e.getAttribute('points').split(' ').length);
    expect(await pts()).toBe(3);                           // hai ngày trong khoảng + điểm mang sang
    await page.click('#prog-range [data-v="0"]');
    expect(await pts()).toBe(4);
    await expect(page.locator('#prog-sub')).toHaveText('+150 từ ngày đầu');
    const q = await page.locator('#prog-chart svg').boundingBox();
    await page.mouse.click(q.x + 42, q.y + 80);
    await expect(page.locator('#prog-tip')).toContainText('950 điểm, tự giải đúng 10/20 bài');
    await page.click('#prog-table summary');
    await expect(page.locator('#prog-rows tr')).toHaveCount(4);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    // Có trong tệp sao lưu; dữ liệu sai dạng bị từ chối
    expect(await page.evaluate(() => 'rate' in window.A.Backup.clean(window.A.Backup.collect()).data)).toBe(true);
    for (const bad of [{ r: 5, n: 1, days: [] }, { r: 900, n: 1, days: [[2, 900, 1, 2]] }, { r: 900, n: 1, days: [[3, 900, 1, 1], [2, 900, 1, 1]] }, [], { r: 900, n: 1 }]) {
      expect(await page.evaluate(v => { const o = window.A.Backup.collect(); o.data.rate = JSON.stringify(v); return window.A.Backup.clean(o); }, bad)).toBeNull();
    }
    await page.evaluate(k => localStorage.setItem(k, '{"r":"x"}'), store + 'rate');
    expect(await page.evaluate(() => window.R.get())).toEqual({ r: 900, n: 0, days: [] });
    await page.click('#prog-back');
    await expect(page.locator('#play-home')).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test('điểm trình độ: chế độ tính giờ không tính; hết bài mới thì vẫn có bài cũ để làm', async ({ page }) => {
  await open(page, 'co-vua', '__xc');
  await page.evaluate(() => { window.A.showTab('tac'); window.A.Tac.startMode('surv'); });
  await page.evaluate(() => window.solve());
  expect((await page.evaluate(() => window.R.get())).n).toBe(0);
  await page.evaluate(() => { window.A.Tac.showList(); PUZZLES.forEach(p => { window.A.Puz.done[p.id] = 1; }); TACTICS.forEach(p => { window.A.Tac.done[p.id] = 1; }); });
  const ref = await page.evaluate(() => window.R.pick([]));
  expect(ref).toMatch(/^(puz|tac):/);
  await page.evaluate(r => { window.R.begin(r); window.R.result(r, true); }, ref);
  expect((await page.evaluate(() => window.R.get())).n).toBe(0);
});
