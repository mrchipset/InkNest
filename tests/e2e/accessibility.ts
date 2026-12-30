import { expect, test, type Page } from "@playwright/test";

export async function checkAccessibility(page: Page) {
  await test.step("navigate narrow pages and short desktop menus by keyboard", async () => {
    const previous = page.viewportSize()!;
    await page.emulateMedia({ reducedMotion: "reduce" });
    try {
      for (const path of [
        "/",
        "/archives",
        "/search",
        "/series",
        "/admin",
        "/admin/posts",
        "/admin/posts/new",
        "/admin/knowledge",
        "/admin/media",
        "/admin/system",
        "/admin/maintenance",
      ]) {
        await page.setViewportSize({ width: 320, height: 600 });
        await page.goto(path);
        const main = page.getByRole("main");
        await expect(main).toBeVisible();
        await page.keyboard.press("Tab");
        const skip = page.getByRole("link", { name: "跳到主要内容" });
        await expect(skip).toBeFocused();
        await expect(skip).toBeInViewport();
        await page.keyboard.press("Enter");
        await expect(main).toBeFocused();
        await expect(main).toBeInViewport();
        for (const width of [320, 390, 768]) {
          await page.setViewportSize({ width, height: 600 });
          await expect
            .poll(
              () => page.evaluate(() => document.documentElement.scrollWidth),
              { message: path + " @ " + width, timeout: 3000 },
            )
            .toBeLessThanOrEqual(width);
        }
      }
      await page.setViewportSize({ width: 1024, height: 440 });
      await page.goto("/admin");
      const menu = page.getByRole("navigation", { name: "后台导航" });
      const last = menu.getByRole("link").last();
      await menu.getByRole("link", { name: "账号与会话" }).focus();
      await page.keyboard.press("Tab");
      await expect(last).toBeFocused();
      await expect(last).toBeInViewport({ ratio: 0.95 });
    } finally {
      await page.setViewportSize(previous);
      await page.emulateMedia({ reducedMotion: null });
    }
  });
}
