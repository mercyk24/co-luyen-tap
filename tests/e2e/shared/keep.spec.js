// [DÙNG CHUNG] Nhắc sao lưu trên trang chủ (Keep trong src/shared/app/70-settings.js) và nút tròn mở thanh điều hướng
// không đè lên nút nào khi giải bài.
const { test, expect } = require('@playwright/test');
const DAY = 86400e3;

async function open(page, dir, api, store, data) {
  await page.addInitScript(([s, d]) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    Object.keys(d).forEach(k => localStorage.setItem(s + k, JSON.stringify(d[k])));
  }, [store, data]);
  await page.goto(dir + '/');
  await page.waitForFunction(a => window.crossOriginIsolated && window[a] && window[a].Keep, api);
}
const some = n => Object.fromEntries(Array.from({ length: n }, (_, i) => [i + 1, 1]));

for (const [dir, api, store] of [['co-tuong', '__xq', 'xq_'], ['co-vua', '__xc', 'xc_'], ['co-vay', '__xv', 'xv_']]) {
  test(dir + ': nhắc sao lưu khi đã có tiến độ, sao lưu xong thì thôi nhắc', async ({ page }) => {
    await open(page, dir, api, store, { puz_done: dir === 'co-vay' ? Object.keys(some(12)).map(Number) : some(12) });   // cờ vây lưu danh sách mã bài
    await expect(page.locator('#keep')).toBeVisible();
    await expect(page.locator('#keep-why')).toHaveText('Safari có thể xoá tiến độ nếu lâu không mở app.');   // máy giả lập là iPhone
    await expect(page.locator('#keep-ios')).toBeVisible();
    // Máy không chia sẻ được tệp thì tải tệp về; hai cách đều phải ghi lại ngày sao lưu
    await page.evaluate(() => { navigator.canShare = () => false; });
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#keep-save')]);
    expect(dl.suggestedFilename()).toContain(dir + '-sao-luu-');
    await expect(page.locator('#keep')).toBeHidden();
    await expect(page.locator('#bk-now')).toContainText('Sao lưu gần nhất');
    await page.reload();
    await page.waitForFunction(a => window[a] && window[a].Keep, api);
    await expect(page.locator('#keep')).toBeHidden();
    // Quá 30 ngày thì nhắc lại
    await page.evaluate(([a, t]) => { window[a].Store.set('backup_at', t); window[a].Keep.render(); }, [api, Date.now() - 31 * DAY]);
    await expect(page.locator('#keep')).toBeVisible();
  });

  test(dir + ': nút tròn mở thanh điều hướng không đè lên nút hay bàn cờ khi giải bài', async ({ page }) => {
    await open(page, dir, api, store, {});
    await page.evaluate(a => { window[a].showTab('puz'); window[a].Puz.open(PUZZLES[0].id); }, api);
    for (const [width, height] of [[320, 568], [375, 667], [390, 664]]) {
      await page.setViewportSize({ width, height });
      const h = page.locator('#nav-handle');
      await expect(h).toBeVisible();
      const hit = await h.evaluate(el => {
        const q = el.getBoundingClientRect();
        return [...document.querySelectorAll('main button, main svg')].map(e => e.getBoundingClientRect())
          .filter(r => r.width && r.left < q.right && r.right > q.left && r.top < q.bottom && r.bottom > q.top).length;
      });
      expect(hit, width + 'x' + height).toBe(0);
    }
    await page.click('#nav-handle');
    await expect(page.locator('.tab[data-tab="play"]')).toBeVisible();
  });
}

test('nhắc sao lưu: ít tiến độ thì không nhắc, "Để sau" thì nghỉ 30 ngày, huỷ chia sẻ không tính là đã sao lưu', async ({ page }) => {
  await open(page, 'co-tuong', '__xq', 'xq_', { puz_done: some(9) });
  await expect(page.locator('#keep')).toBeHidden();
  const set = (k, v) => page.evaluate(([k, v]) => { window.__xq.Store.set(k, v); window.__xq.Keep.render(); }, [k, v]);
  await set('puz_done', some(10));
  await expect(page.locator('#keep')).toBeVisible();
  await page.evaluate(() => { navigator.canShare = () => true; navigator.share = () => Promise.reject(new Error('huỷ')); });
  await page.click('#keep-save');
  await page.waitForTimeout(200);
  await expect(page.locator('#keep')).toBeVisible();
  await page.click('#keep-later');
  await expect(page.locator('#keep')).toBeHidden();
  await set('keep_later', Date.now() - 31 * DAY);
  await expect(page.locator('#keep')).toBeVisible();
  await page.evaluate(() => { navigator.share = () => Promise.resolve(); });
  await page.click('#keep-save');
  await expect(page.locator('#keep')).toBeHidden();
});
