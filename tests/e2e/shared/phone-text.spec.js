// [DÙNG CHUNG] Chữ trên màn hình điện thoại (375×667): chú thích đầu mục chỉ một dòng, bấm "Chi tiết" mới mở;
// nút Bắt đầu của màn hình Đấu với máy thấy được ngay, không bị thanh tab che; trang không tràn ngang.
const { test, expect } = require('@playwright/test');
test.use({ viewport: { width: 375, height: 667 } });

for (const [dir, api, tabs] of [['co-tuong', '__xq', ['puz', 'tac', 'op', 'ana']], ['co-vua', '__xc', ['puz', 'tac', 'op', 'ana']], ['co-vay', '__xv', ['les', 'puz', 'ana']]]) {
  test(dir + ': chú thích gọn và nút Bắt đầu thấy ngay trên điện thoại', async ({ page }) => {
    await page.goto('/' + dir + '/');
    await page.waitForFunction(a => window.crossOriginIsolated && window[a] && window[a].Play, api);
    const wide = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(await wide()).toBe(true);
    await page.click('#play-mode [data-m="ai"]');
    const start = page.locator('#ai-start');
    await expect(start).toBeVisible();
    const b = await start.boundingBox(), nav = await page.locator('nav.tabs').boundingBox();
    expect(b.y).toBeGreaterThan(0);
    expect(b.y + b.height).toBeLessThanOrEqual(nav.y);
    await start.click({ trial: true });
    for (const t of tabs) {
      await page.evaluate(([a, t]) => window[a].showTab(t), [api, t]);
      const tip = page.locator('.view:visible .tip').first(), sum = tip.locator('summary');
      await expect(sum).toBeVisible();
      expect((await sum.boundingBox()).height, t).toBeLessThan(40);   // một dòng
      await expect(tip.locator('p')).toBeHidden();
      await sum.click();
      await expect(tip.locator('p')).toBeVisible();
      expect(await wide(), t).toBe(true);
    }
  });
}
