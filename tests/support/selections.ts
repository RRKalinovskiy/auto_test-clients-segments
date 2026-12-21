import { expect, type Locator, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { RUN_META_PATH, SELECTION_PREFIX, SEGMENTS_URL } from './constants';

export type RunMeta = {
  runId: string;
  /** Общий префикс всех выборок прогона: «АТ Группы ЧЗ <runId>». */
  selectionPrefix: string;
  createdAt: string;
};

export function readRunMeta(): RunMeta {
  const raw = readFileSync(RUN_META_PATH, 'utf8');
  return JSON.parse(raw) as RunMeta;
}

export function selectionNameFor(runId: string, scenarioSuffix: string): string {
  return `${SELECTION_PREFIX} ${runId} ${scenarioSuffix}`;
}

/** Открывает страницу списка выборок и ждёт загрузку списка. */
export async function openSegmentsPage(page: Page): Promise<void> {
  await page.goto(SEGMENTS_URL, { waitUntil: 'domcontentloaded', timeout: 90_000 });
  const addButton = page.locator('[data-qa="sabyPage-addButton"]');
  await expect(addButton).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('[data-qa="row"]').first()).toBeVisible({ timeout: 60_000 });
  // Ждём, пока список отрисует не только строки папок, но и выборки.
  await expect
    .poll(async () => page.locator('[data-qa="row"]').count(), { timeout: 30_000 })
    .toBeGreaterThan(5);
}

/** Видимая панель создания/редактирования выборки. */
export function getSelectionPanel(page: Page): Locator {
  return page.locator('[data-qa="SelectionPanelExt-Popup__container"]').filter({ visible: true }).first();
}

/** Строка выборки в списке по точному названию. */
export function selectionRow(page: Page, name: string): Locator {
  return page.locator('[data-qa="row"]').filter({ has: page.getByText(name, { exact: true }) });
}

/** Открывает форму новой выборки кнопкой «+». */
export async function openNewSelectionForm(page: Page): Promise<Locator> {
  await page.locator('[data-qa="sabyPage-addButton"]').click();
  const panel = getSelectionPanel(page);
  await expect(panel).toBeVisible({ timeout: 30_000 });
  return panel;
}

/**
 * Раскрывает полный список фильтров («Другие параметры отбора»).
 *
 * Панель фильтров подгружается асинхронно, и первый клик по ссылке может
 * потеряться. Поэтому повторяем клик, пока фильтр «Спецреестры» не станет
 * видимым (web-first ожидание через expect.toPass).
 */
async function expandOtherFilters(panel: Locator): Promise<void> {
  const other = panel.getByText('Другие параметры отбора', { exact: true });
  const specItem = panel.locator('[data-qa="filter_item__SpecRegister"]');

  await expect(async () => {
    if (!(await specItem.isVisible().catch(() => false))) {
      await other.click({ timeout: 5_000 });
    }
    await expect(specItem).toBeVisible({ timeout: 2_500 });
  }).toPass({ timeout: 40_000, intervals: [500, 1_000, 1_500, 2_000] });
}

/**
 * Выбирает значение в фильтре «Спецреестры».
 * После выбора в правой панели должна появиться строка SpecRegister
 * с чипом выбранного значения.
 */
export async function selectSpecRegister(panel: Locator, page: Page, value: string): Promise<void> {
  await expandOtherFilters(panel);

  const filterItem = panel.locator('[data-qa="filter_item__SpecRegister"]');
  await filterItem.click();

  const popup = page
    .locator('.controls-Popup')
    .filter({ visible: true })
    .filter({ has: page.getByText('Специальные реестры', { exact: true }) })
    .last();
  await expect(popup).toBeVisible({ timeout: 30_000 });

  const option = popup.locator('[data-qa="item"]').filter({ hasText: value }).first();
  await expect(option).toBeVisible({ timeout: 30_000 });
  await option.click();

  await expect(popup).toBeHidden({ timeout: 30_000 });

  const specRow = panel.locator('tr[data-id="SpecRegister"]');
  await expect(specRow).toBeVisible({ timeout: 30_000 });
  await expect(
    specRow.locator('[data-qa="SelectedCollection__item"]').filter({ hasText: value }),
  ).toBeVisible({ timeout: 30_000 });
}

/** Выбирает группу товаров в строке MarkingGroups через попап «Группа товаров». */
export async function selectMarkingGroup(panel: Locator, page: Page, group: string): Promise<void> {
  const markingRow = panel.locator('tr[data-id="MarkingGroups"]');
  await expect(markingRow).toBeVisible({ timeout: 30_000 });

  await markingRow.getByText('Все группы', { exact: true }).click();

  const popup = page
    .locator('.controls-Popup')
    .filter({ visible: true })
    .filter({ has: page.getByText('Группа товаров', { exact: true }) })
    .last();
  await expect(popup).toBeVisible({ timeout: 30_000 });

  const option = popup.locator('[data-qa="item"]').filter({ hasText: group }).first();
  await expect(option).toBeVisible({ timeout: 30_000 });
  await option.click();

  await expect(popup).toBeHidden({ timeout: 30_000 });
  await expect(markingRow.getByText(group, { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(markingRow.getByText('Все группы', { exact: true })).toBeHidden({ timeout: 30_000 });
}

/** Заполняет название выборки. */
export async function fillSelectionName(panel: Locator, name: string): Promise<void> {
  const input = panel.locator('[data-qa="SelectionPanel-Popup__name"] input');
  await expect(input).toBeVisible({ timeout: 30_000 });
  await input.fill(name);
  await expect(input).toHaveValue(name);
}

/** Нажимает «Сохранить» и ждёт открытия карточки сохранённой выборки. */
export async function saveSelectionForm(page: Page, panel: Locator, name: string): Promise<void> {
  await panel.locator('[data-qa="SelectionPanel-Popup__saveButton"]').click();
  await expect(panel).toBeHidden({ timeout: 60_000 });
  await expect(
    page.locator('[data-qa="SelectionCard-Popup__name"]:visible').filter({ hasText: name }),
  ).toBeVisible({ timeout: 60_000 });
}

/** Проверяет клиентов в результатах выборки: наличие и отсутствие. */
export async function expectSelectionResults(
  page: Page,
  selectionName: string,
  expectedPresent: string[],
  expectedAbsent: string[],
): Promise<void> {
  await expect(
    page.locator('[data-qa="SelectionCard-Popup__name"]:visible').filter({ hasText: selectionName }),
  ).toBeVisible({ timeout: 60_000 });

  const clientNames = page.locator('[data-qa="crm_ClientMainInfo__name"]:visible');
  await expect(clientNames.first()).toBeVisible({ timeout: 120_000 });

  for (const client of expectedPresent) {
    await expect(clientNames.filter({ hasText: client }).first()).toBeVisible({ timeout: 30_000 });
  }
  for (const client of expectedAbsent) {
    await expect(clientNames.filter({ hasText: client })).toHaveCount(0);
  }
}

/** Закрывает карточку сохранённой выборки (Escape), возвращаясь к списку. */
export async function closeSelectionCard(page: Page): Promise<void> {
  await expect(page.locator('[data-qa="SelectionCard-Popup__name"]:visible').first()).toBeVisible({
    timeout: 30_000,
  });
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-qa="SelectionCard-Popup__name"]:visible')).toHaveCount(0, {
    timeout: 30_000,
  });
}

/**
 * Удаляет открытую карточку выборки через меню «⋮» → «Удалить» → «Да».
 * Не вызывать, если открыта чужая выборка.
 */
export async function deleteSelectionFromOpenCard(page: Page): Promise<void> {
  await expect(page.locator('[data-qa="SelectionCard-Popup__name"]:visible').first()).toBeVisible({
    timeout: 30_000,
  });

  await page.locator('[data-qa="controls-Toolbar__menu"]:visible').last().click();

  const deleteItem = page.getByText('Удалить', { exact: true }).filter({ visible: true }).last();
  await expect(deleteItem).toBeVisible({ timeout: 15_000 });
  await deleteItem.click();

  const confirm = page.locator('.controls-Confirmation_popup:visible').last();
  await expect(confirm).toBeVisible({ timeout: 20_000 });
  await expect(confirm).toContainText('Удалить выборку?');
  await confirm.getByText('Да', { exact: true }).click();

  await expect(confirm).toBeHidden({ timeout: 30_000 });
  await expect(page.locator('[data-qa="SelectionCard-Popup__name"]:visible')).toHaveCount(0, {
    timeout: 30_000,
  });
}

/**
 * Удаляет выборку по точному названию: из открытой карточки, если она
 * открыта, иначе открывает строку в списке и удаляет через меню.
 * Если выборки нет — ничего не делает.
 */
export async function deleteSelectionByName(page: Page, name: string): Promise<void> {
  const openCardWithName = page
    .locator('[data-qa="SelectionCard-Popup__name"]:visible')
    .filter({ hasText: name });
  if ((await openCardWithName.count()) > 0) {
    await deleteSelectionFromOpenCard(page);
    return;
  }

  await openSegmentsPage(page);
  const row = selectionRow(page, name).first();
  if ((await row.count()) === 0) return;

  await row.getByText(name, { exact: true }).click();
  await expect(
    page.locator('[data-qa="SelectionCard-Popup__name"]:visible').filter({ hasText: name }),
  ).toBeVisible({ timeout: 30_000 });

  await deleteSelectionFromOpenCard(page);
}

/**
 * Проверяет, что выборки с названием нет в списке: после перезагрузки
 * страницы и после поиска по названию.
 */
export async function expectSelectionAbsent(page: Page, name: string): Promise<void> {
  await openSegmentsPage(page);
  await expect(selectionRow(page, name)).toHaveCount(0, { timeout: 30_000 });
  await expect(page.getByText(name, { exact: true })).toHaveCount(0, { timeout: 30_000 });

  const searchInput = page.locator('input[inputmode="search"]').first();
  await expect(searchInput).toBeVisible({ timeout: 30_000 });
  await searchInput.fill(name);
  await searchInput.press('Enter');

  await expect
    .poll(
      async () => {
        const rows = await page.locator('[data-qa="row"]').allInnerTexts();
        return rows.some((text) => text.includes(name));
      },
      { timeout: 20_000 },
    )
    .toBe(false);
  await expect(selectionRow(page, name)).toHaveCount(0);
  await expect(page.getByText(name, { exact: true })).toHaveCount(0);

  await searchInput.fill('');
  await searchInput.press('Enter').catch(() => undefined);
}

/** Возвращает названия выборок в списке, начинающиеся с префикса прогона. */
export async function listSelectionNamesByPrefix(page: Page, prefix: string): Promise<string[]> {
  const rows = page.locator('[data-qa="row"]').filter({ hasText: prefix });
  const texts = await rows.allInnerTexts();
  const names = texts
    .map((text) => text.split(/\r?\n/)[0]?.trim() ?? '')
    .filter((name) => name.startsWith(prefix));
  return [...new Set(names)];
}

/**
 * Закрывает форму создания выборки без сохранения.
 * В диалоге «Сохранить изменения?» нажимает «Нет» (не «Да»).
 */
export async function discardSelectionForm(page: Page): Promise<void> {
  const panel = getSelectionPanel(page);
  if (!(await panel.isVisible().catch(() => false))) return;

  const closeButton = panel.locator('[data-qa="controls-stack-Button__close"]').first();
  await closeButton.click({ timeout: 10_000 }).catch(() => undefined);

  const confirm = page.locator('.controls-Confirmation_popup:visible').last();
  await Promise.race([
    panel.waitFor({ state: 'hidden', timeout: 8_000 }).catch(() => undefined),
    confirm.waitFor({ state: 'visible', timeout: 8_000 }).catch(() => undefined),
  ]);

  if (await confirm.isVisible().catch(() => false)) {
    const text = await confirm.innerText().catch(() => '');
    if (text.includes('Сохранить изменения') || text.includes('Удалить выборку')) {
      await confirm.getByText('Нет', { exact: true }).click().catch(() => undefined);
    } else {
      await confirm.getByText('Отмена', { exact: true }).click().catch(() => undefined);
    }
    await expect(confirm).toBeHidden({ timeout: 10_000 }).catch(() => undefined);
    await expect(panel).toBeHidden({ timeout: 10_000 }).catch(() => undefined);
  }

  if (await panel.isVisible().catch(() => false)) {
    await page
      .goto(SEGMENTS_URL, { waitUntil: 'domcontentloaded', timeout: 90_000 })
      .catch(() => undefined);
  }
}
