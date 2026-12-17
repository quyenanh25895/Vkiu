import { expect, test } from "@playwright/test";

test.describe("TC-PUB / TC-AUTH / TC-SEC: Live E2E Smoke & Security Verification", () => {
  test("TC-AUTH-01: public /register and /signup routes are disabled (404)", async ({ request }) => {
    const r1 = await request.get("/register");
    expect(r1.status()).toBe(404);
    const r2 = await request.get("/signup");
    expect(r2.status()).toBe(404);
  });

  test("TC-AUTH-05 & TC-AUTH-06: unauthenticated access to /lop-hoc and /quan-tri redirects to /dang-nhap", async ({
    page,
  }) => {
    const protectedRoutes = [
      "/lop-hoc",
      "/quan-tri",
      "/quan-tri/hoc-sinh",
      "/quan-tri/de-thi",
      "/quan-tri/thong-ke",
      "/quan-tri/cai-dat",
      "/quan-tri/game",
    ];

    for (const route of protectedRoutes) {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      expect(page.url()).toContain("/dang-nhap");
    }
  });

  test("TC-AUTH-07: protected APIs reject unauthenticated requests", async ({ request }) => {
    expect((await request.get("/api/admin/export-scores")).status()).toBe(403);
    expect((await request.get("/api/admin/backup")).status()).toBe(403);
    expect(
      (
        await request.post("/api/notes", {
          data: { lessonId: "fake", content: "test" },
        })
      ).status()
    ).toBe(401);
    expect((await request.post("/api/submissions/upload")).status()).toBe(401);
  });

  test("TC-PUB-01..04 & TC-SEC-07: public pages, SEO endpoints, and security headers", async ({
    page,
    request,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    const homeRes = await page.goto("/", { waitUntil: "networkidle" });
    expect(homeRes?.status()).toBe(200);
    const headers = homeRes?.headers() ?? {};
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBeTruthy();

    for (const path of ["/tai-lieu-mien-phi", "/choi", "/chinh-sach-bao-mat", "/dieu-khoan-su-dung", "/dang-nhap"]) {
      const res = await page.goto(path, { waitUntil: "domcontentloaded" });
      expect(res?.status(), `Expected 200 for ${path}`).toBe(200);
      await expect(page.locator("body")).toBeVisible();
    }

    const robots = await request.get("/robots.txt");
    expect(robots.status()).toBe(200);
    const robotsText = await robots.text();
    expect(robotsText).toContain("/quan-tri");
    expect(robotsText).toContain("/lop-hoc");

    const sitemap = await request.get("/sitemap.xml");
    expect(sitemap.status()).toBe(200);
    expect(await sitemap.text()).toContain("<urlset");

    expect(pageErrors).toEqual([]);
  });

  test("TC-GAME-01 & TC-GAME-02: Game API PIN validation & public flashcard deck smoke", async ({
    page,
    request,
  }) => {
    expect((await request.get("/api/game/123")).status()).toBe(400);
    expect((await request.get("/api/game/000000")).status()).toBe(404);

    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.goto("/choi", { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: "Phòng chơi đang mở" })).toBeVisible();
    await expect(page.locator("#game-pin-input")).toBeVisible();

    const openRoomLink = page.locator('a[href^="/choi/"]').filter({ hasText: /PIN \d{6}/ }).first();
    if ((await openRoomLink.count()) > 0) {
      const roomHref = await openRoomLink.getAttribute("href");
      expect(roomHref).toMatch(/^\/choi\/\d{6}$/);
      const roomRes = await page.goto(roomHref!, { waitUntil: "load" });
      expect(roomRes?.status()).toBe(200);
      await expect(page.locator("body")).toBeVisible();
      await page.goto("/choi", { waitUntil: "networkidle" });
    }

    const deckLink = page.locator('a[href^="/choi/the-nho/"]').first();
    if ((await deckLink.count()) > 0) {
      const href = await deckLink.getAttribute("href");
      expect(href).toMatch(/^\/choi\/the-nho\//);
      const deckRes = await page.goto(href!, { waitUntil: "networkidle" });
      expect(deckRes?.status()).toBe(200);
      await expect(page.getByText("Lật thẻ 3D").first()).toBeVisible();
      await expect(page.getByText("Sinh tồn 3 Tim").first()).toBeVisible();
      await expect(page.getByText("Ghép đôi Kỷ lục").first()).toBeVisible();
      await expect(page.getByText("Đúng / Sai 45s").first()).toBeVisible();
    }
    expect(pageErrors).toEqual([]);
  });

  test("TC-AUTH-03 & TC-AUTH-04: invalid credentials & locked error alert on /dang-nhap", async ({
    page,
  }) => {
    await page.goto("/dang-nhap?error=locked", { waitUntil: "domcontentloaded" });
    await expect(page.locator('form [role="alert"]')).toContainText("bị khóa");

    await page.goto("/dang-nhap", { waitUntil: "networkidle" });
    await page.locator("#login-id").fill("khong_ton_tai_qa_test");
    await page.locator("#login-password").fill("sai_mat_khau_123");
    await page.locator('button[type="submit"]').click();

    await expect(page.locator('form [role="alert"]')).toBeVisible({ timeout: 10_000 });
    expect(page.url()).toContain("/dang-nhap");
  });
});
