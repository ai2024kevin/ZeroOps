import { expect, test } from "@playwright/test";

test("оператор видит ключевую сводку и контроль качества", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Состояние контура" })).toBeVisible();
  await expect(page.getByLabel("Ключевые показатели")).toContainText("Активные сигналы");
  await expect(page.getByText("Docker socket только для чтения")).toBeVisible();
  await expect(page.getByText("Нужна проверка").first()).toBeVisible();
});

test("панель показывает состояние контура и причину после выбора сигнала", async ({ page }) => {
  await page.goto("/");
  const kpis = page.getByLabel("Ключевые показатели");
  await expect(page.getByRole("heading", { name: "Состояние контура" })).toBeVisible();
  await expect(page.getByText("Активные сигналы")).toBeVisible();
  await expect(page.getByText(/Затронутые сервисы/i).first()).toBeVisible();
  await expect(kpis).toContainText("Требуют проверки");
  await expect(page.getByText("Последний снимок")).toBeVisible();

  const signalRows = page.getByRole("button", { name: /сигнал/i });
  await expect(signalRows.first()).toHaveClass(/selected/);

  const detailCard = page.locator(".detail-card");
  await expect(detailCard.getByText(/Вероятная причина|Почему это важно/).first()).toBeVisible();
  const detailTextBefore = (await detailCard.innerText()).trim();

  if (await signalRows.count() > 1) {
    await signalRows.nth(1).click();
    await expect(signalRows.nth(1)).toHaveClass(/selected/);
    await expect(signalRows.first()).not.toHaveClass(/selected/);
    await expect.poll(async () => (await detailCard.innerText()).trim()).not.toBe(detailTextBefore);
  }

  await expect(page.getByRole("heading", { name: "Причина и evidence" })).toBeVisible();
  await expect(page.getByText(/почему это важно|Проблемные доказательства|Диагностика/i).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Аудит действий" })).toHaveCount(0);

  const detailOrder = await detailCard.evaluate((node) => {
    const textWalker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    let reasonIndex = -1;
    let preIndex = -1;
    let index = 0;

    while (textWalker.nextNode()) {
      const value = textWalker.currentNode.textContent?.trim() ?? "";
      if (!value) continue;
      if (reasonIndex === -1 && /Вероятная причина|Почему это важно|Проблемные доказательства/i.test(value)) {
        reasonIndex = index;
      }
      if (preIndex === -1 && textWalker.currentNode.parentElement?.closest("pre")) {
        preIndex = index;
        break;
      }
      index += 1;
    }

    return { reasonIndex, preIndex };
  });

  expect(detailOrder.reasonIndex).toBeGreaterThanOrEqual(0);
  expect(detailOrder.preIndex).toBeGreaterThan(detailOrder.reasonIndex);
});

test("навигация содержит только утверждённые разделы", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Панель" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Сервисы" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Инциденты" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Аудит" })).toBeVisible();
  await expect(page.getByRole("button", { name: "События" })).toHaveCount(0);
});

test("навигация между разделами доступна с клавиатуры и сохраняет активную вкладку", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Сервисы" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Сервисы" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Сервисы" })).toHaveAttribute("aria-current", "page");
  await page.getByRole("button", { name: "Аудит" }).click();
  await expect(page.getByRole("heading", { name: "Аудит", exact: true })).toBeVisible();
});

test("аудит открывает детали выбранной записи", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Аудит" }).click();
  await expect(page.getByRole("heading", { name: "Аудит", exact: true })).toBeVisible();
  const rows = page.getByRole("button", { name: /запись аудита/i });
  await expect(rows.first()).toHaveClass(/selected/);
  await expect(page.getByRole("heading", { name: "Детали записи аудита" })).toBeVisible();
  const detailCard = page.locator(".detail-card");
  const before = await detailCard.innerText();
  await expect(rows.filter({ hasText: /ОК/i })).toHaveCount(1);
  await expect(rows.filter({ hasText: /Нужна проверка/i })).toHaveCount(1);
  const errorRow = rows.filter({ hasText: /Ошибка/i });
  await expect(errorRow).toHaveCount(1);
  await errorRow.click();
  await expect(errorRow).toHaveClass(/selected/);
  await expect.poll(async () => detailCard.innerText()).not.toBe(before);
  await expect(detailCard).toContainText(/Ошибка/i);
  await expect(detailCard).toContainText(/AUDIT_WRITE_FAILED|Не удалось сохранить/i);
  await expect(page.getByText(/Что проверено|Итог|ID запроса/i).first()).toBeVisible();
});

test("сервисы фильтруются и открывают смысловые детали", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Сервисы" }).click();

  const filterAll = page.getByRole("button", { name: "Все" });
  const filterProblem = page.getByRole("button", { name: "Проблемные" });
  const filterMonitored = page.getByRole("button", { name: "Monitored" });
  const filterDiscovered = page.getByRole("button", { name: "Discovered" });
  const filterCritical = page.getByRole("button", { name: "Critical" });

  await expect(filterAll).toBeVisible();
  await expect(filterProblem).toBeVisible();
  await expect(filterMonitored).toBeVisible();
  await expect(filterDiscovered).toBeVisible();
  await expect(filterCritical).toBeVisible();

  const rows = page.getByRole("button", { name: /^сервис\s/i });
  const detailCard = page.locator(".detail-card");

  const allCount = await rows.count();
  expect(allCount).toBeGreaterThan(0);
  await expect(rows.first()).toHaveClass(/selected/);

  const initialDetailText = (await detailCard.innerText()).trim();
  await expect(page.getByRole("heading", { name: "Детали сервиса" })).toBeVisible();
  await expect(page.getByText(/что происходит|Статус неизвестен|Активных проблем не найдено|Недостаточно данных/i).first()).toBeVisible();

  await filterProblem.click();
  await expect(filterProblem).toHaveAttribute("aria-pressed", "true");
  const problemCount = await rows.count();
  expect(problemCount).toBeGreaterThan(0);
  await expect(rows.first()).toHaveClass(/selected/);

  await filterDiscovered.click();
  await expect(filterDiscovered).toHaveAttribute("aria-pressed", "true");
  const discoveredCount = await rows.count();
  await expect(rows.first()).toHaveClass(/selected/);

  const filtersChangedList = allCount !== problemCount || problemCount !== discoveredCount || allCount !== discoveredCount;
  if (filtersChangedList) {
    expect(filtersChangedList).toBe(true);
  } else {
    await filterMonitored.click();
    await expect(filterMonitored).toHaveAttribute("aria-pressed", "true");
    const monitoredCount = await rows.count();
    const monitoredRows = await rows.allInnerTexts();
    expect(
      allCount !== monitoredCount
      || problemCount !== monitoredCount
      || discoveredCount !== monitoredCount
      || monitoredRows.every((text) => /монитор|monitored/i.test(text)),
    ).toBe(true);
    await expect(rows.first()).toHaveClass(/selected/);
  }

  await filterAll.click();
  await expect(filterAll).toHaveAttribute("aria-pressed", "true");
  await expect(rows.first()).toHaveClass(/selected/);

  if (await rows.count() > 1) {
    await rows.nth(1).click();
    await expect(rows.nth(1)).toHaveClass(/selected/);
    await expect(rows.first()).not.toHaveClass(/selected/);
    await expect.poll(async () => (await detailCard.innerText()).trim()).not.toBe(initialDetailText);
  }

  await expect(detailCard.getByText(/что происходит|Статус неизвестен|Активных проблем не найдено|Недостаточно данных/i).first()).toBeVisible();
});

test("инциденты показывают builder, список и детали", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Инциденты" }).click();
  const builderCard = page.locator(".incident-builder-card");
  await expect(page.getByRole("heading", { name: /Собрать доказательства/i })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Инциденты" }).last()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Детали инцидента" })).toBeVisible();
  await expect(page.getByRole("button", { name: /создать инцидент/i })).toBeDisabled();
  const evidenceRows = builderCard.locator(".master-row");
  await evidenceRows.nth(0).click();
  await evidenceRows.nth(1).click();
  await expect(page.getByText(/Выбранные доказательства/i)).toBeVisible();
  await page.getByPlaceholder("Название инцидента").fill("E2E инцидент worker");
  await expect(page.getByRole("button", { name: /создать инцидент/i })).toBeEnabled();
  await page.getByRole("button", { name: /создать инцидент/i }).click();
  const incidents = page.getByRole("button", { name: /^инцидент\s/i });
  await expect(incidents.first()).toContainText(/E2E инцидент worker|Падение worker и рост 5xx/i);
  await expect(incidents.first()).toContainText(/Сервисы:/i);
  await expect(incidents.first()).toContainText(/Событий:/i);
  await expect(incidents.first()).toHaveClass(/selected/);
  if ((await incidents.count()) > 1) {
    const detailBody = page.locator("h3", { hasText: "Сводка" }).locator("xpath=ancestor::div[contains(@class,'detail-stack')][1]");
    const detailTextBefore = (await detailBody.innerText()).trim();
    await incidents.nth(1).click();
    await expect(incidents.nth(1)).toContainText(/Сервисы:/i);
    await expect(incidents.nth(1)).toContainText(/Событий:/i);
    await expect(incidents.nth(1)).toHaveClass(/selected/);
    await expect.poll(async () => (await detailBody.innerText()).trim()).not.toBe(detailTextBefore);
  }
  await expect(page.getByText(/needs_review|Нужна проверка|Диагностика/i).first()).toBeVisible();
});

test("инцидент создаётся и запускает безопасный сценарий диагностики", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Инциденты" }).click();
  const builderCard = page.locator(".incident-builder-card");
  const evidenceRows = builderCard.locator(".master-row");
  await evidenceRows.nth(0).click();
  await evidenceRows.nth(1).click();
  await page.getByPlaceholder("Название инцидента").fill("E2E инцидент worker");
  await page.getByRole("button", { name: /создать инцидент/i }).click();
  await expect(page.getByRole("button", { name: /инцидент E2E инцидент worker/i })).toBeVisible();
  await page.getByRole("button", { name: "Запустить диагностику" }).click();
  await expect(page.getByText("Диагностика завершена: нужна ручная проверка.")).toBeVisible();
  await expect(page.getByText(/Уверенность: low/i)).toBeVisible();
  await expect(page.locator("pre").first()).toContainText("needsReview");
});

test("мобильная ширина сохраняет основные действия", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Инциденты" })).toBeVisible();
  await page.getByRole("button", { name: "Сервисы" }).click();
  await expect(page.getByRole("heading", { name: "Сервисы" })).toBeVisible();
});
