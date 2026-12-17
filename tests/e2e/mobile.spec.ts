import { expect, test } from "@playwright/test";

const PUBLIC_SCREENS = [
  "/",
  "/tai-lieu-mien-phi",
  "/choi",
  "/dang-nhap",
  "/chinh-sach-bao-mat",
  "/dieu-khoan-su-dung",
];

test.describe("TC-UI-01: Mobile Responsive 320px & 375px Horizontal Overflow Guard", () => {
  for (const width of [320, 375]) {
    test(`no horizontal overflow or page errors at ${width}px width`, async ({ page }) => {
      const pageErrors: string[] = [];
      page.on("pageerror", (err) => pageErrors.push(err.message));

      await page.setViewportSize({ width, height: 812 });

      for (const route of PUBLIC_SCREENS) {
        const res = await page.goto(route, { waitUntil: "load" });
        expect(res?.status(), `HTTP 200 on ${route}`).toBe(200);
        await expect(page.locator("body")).toBeVisible();

        const metrics = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
        }));

        expect(
          metrics.scrollWidth,
          `Horizontal overflow on ${route} at ${width}px (scrollWidth=${metrics.scrollWidth}, innerWidth=${metrics.innerWidth})`
        ).toBeLessThanOrEqual(metrics.innerWidth + 1);
      }

      expect(pageErrors).toEqual([]);
    });
  }
});
