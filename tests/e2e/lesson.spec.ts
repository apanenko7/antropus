import { expect, test } from "@playwright/test";

const LESSON = "/uk/learn/prompting/clarity";

test.beforeEach(async ({ page }) => {
  await page.goto(LESSON);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test("term opens an explanation popover", async ({ page, isMobile }) => {
  const term = page.getByRole("button", { name: /^промпті:/ }).first();
  if (isMobile) await term.tap();
  else await term.click();
  const popover = page.getByRole("dialog");
  await expect(popover).toBeVisible();
  await expect(popover).toContainText("На практиці");
  await page.keyboard.press("Escape");
  await expect(popover).toBeHidden();
});

test("answering a quiz correctly awards XP once", async ({ page }) => {
  const quiz = page.getByRole("region", { name: "Перевір себе" });
  await quiz.getByRole("button", { name: /бракує контексту/ }).click();
  await expect(quiz.getByRole("status")).toContainText("Правильно");
  await expect(page.getByLabel(/^10 XP$/)).toBeVisible();
});

test("task passes when all criteria are met", async ({ page }) => {
  const task = page.getByRole("region", { name: "Перепиши розмитий промпт" });
  const input = task.getByRole("textbox");
  await input.fill("Напиши пост");
  await task.getByRole("button", { name: "Перевірити" }).click();
  await expect(task.getByRole("status")).toContainText("Ще трохи");

  await input.fill(
    "Напиши пост для Instagram для постійних клієнтів кав'ярні. Знижка 20% на всі напої до 30 листопада. Тон дружній, з легким гумором. До 60 слів.",
  );
  await task.getByRole("button", { name: "Перевірити" }).click();
  await expect(task.getByRole("status")).toContainText("Завдання виконано");
  await expect(page.getByLabel(/^30 XP$/)).toBeVisible();
});

test("completing a lesson shows the next lesson link", async ({ page }) => {
  await page.getByRole("button", { name: /Завершити урок/ }).click();
  await expect(page.getByText("Урок пройдено")).toBeVisible();
  await expect(page.getByRole("link", { name: /Наступний урок: Приклади/ })).toBeVisible();
});

test("page links a favicon that exists", async ({ page, request }) => {
  const hrefs = await page.locator('link[rel="icon"]').evaluateAll(links => links.map(l => l.getAttribute("href")!));
  expect(hrefs).toEqual(["/favicon.ico", "/icon.svg"]);
  for (const href of hrefs) expect((await request.get(href)).status()).toBe(200);
});

test("order question can be solved by dragging", async ({ page, isMobile }) => {
  await page.goto("/uk/learn/prompting/iterate");
  const list = page.getByRole("list", { name: /Розстав у правильному порядку/ });
  const quiz = page.getByRole("region").filter({ has: list });
  const rows = list.getByRole("listitem");
  const target = ["Згрупувати скарги", "Запропонувати покращення", "Перевірити, чи", "Оформити підсумок"];
  await list.scrollIntoViewIfNeeded();
  await page.evaluate(() => document.fonts.ready);
  const cdp = isMobile ? await page.context().newCDPSession(page) : null;

  for (let i = 0; i < target.length; i++) {
    const row = rows.filter({ hasText: target[i] });
    await expect(async () => {
      const from = (await row.locator("[data-drag-handle]").boundingBox())!;
      const to = (await rows.nth(i).boundingBox())!;
      const x = from.x + from.width / 2;
      const y = from.y + from.height / 2;
      const endY = to.y + 4;
      const at = (step: number) => y + ((endY - y) * step) / 20;
      if (Math.abs(endY - y) > to.height / 2) {
        // Mobile sends real touch events, so this also covers the browser not turning the drag into a scroll.
        if (cdp) {
          await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
          for (let s = 1; s <= 20; s++) {
            await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: at(s) }] });
            await page.waitForTimeout(16);
          }
          await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        } else {
          await page.mouse.move(x, y);
          await page.mouse.down();
          for (let s = 1; s <= 20; s++) {
            await page.mouse.move(x, at(s));
            await page.waitForTimeout(16);
          }
          await page.mouse.up();
        }
      }
      await expect(rows.nth(i)).toContainText(target[i], { timeout: 1000 });
    }).toPass({ timeout: 15_000 });
  }

  await quiz.getByRole("button", { name: "Перевірити", exact: true }).click();
  await expect(quiz.getByRole("status")).toContainText("Правильно");
});
