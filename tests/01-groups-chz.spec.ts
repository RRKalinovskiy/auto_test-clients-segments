import { expect, test } from '@playwright/test';
import {
  closeSelectionCard,
  deleteSelectionByName,
  deleteSelectionFromOpenCard,
  discardSelectionForm,
  expectSelectionAbsent,
  expectSelectionResults,
  fillSelectionName,
  openNewSelectionForm,
  openSegmentsPage,
  readRunMeta,
  saveSelectionForm,
  selectMarkingGroup,
  selectSpecRegister,
  selectionNameFor,
  selectionRow,
} from './support/selections';

test.describe('Группы товаров Честного знака (CRM Выборки)', () => {
  /**
   * TC-CHZ-001 (основной сценарий):
   * Спецреестры → «Регистрация в Честном знаке» добавляет строку
   * MarkingGroups («Все группы», без кнопки удаления). Выбираем «Бакалея»,
   * сохраняем выборку с уникальным именем, проверяем клиентов в результатах,
   * удаляем выборку и убеждаемся, что её нет в списке/поиске.
   */
  test('TC-CHZ-001: Регистрация в Честном знаке → группа «Бакалея» → сохранение, результаты и удаление выборки', async ({
    page,
  }) => {
    const { runId } = readRunMeta();
    const selectionName = selectionNameFor(runId, 'TC-CHZ-001');
    let selectionMayExist = false;

    try {
      await openSegmentsPage(page);
      const panel = await openNewSelectionForm(page);

      await selectSpecRegister(panel, page, 'Регистрация в Честном знаке');

      const specRow = panel.locator('tr[data-id="SpecRegister"]');
      const markingRow = panel.locator('tr[data-id="MarkingGroups"]');

      await expect(specRow).toBeVisible();
      await expect(
        specRow
          .locator('[data-qa="SelectedCollection__item"]')
          .filter({ hasText: 'Регистрация в Честном знаке' }),
      ).toBeVisible();
      await expect(specRow.locator('[data-qa="SelectedCollection__item__cross"]')).toHaveAttribute(
        'title',
        'Удалить',
      );

      await expect(markingRow).toBeVisible();
      await expect(markingRow.getByText('Все группы', { exact: true })).toBeVisible();

      // У строки MarkingGroups нет кнопки удаления даже при наведении.
      await markingRow.hover();
      await expect(
        markingRow.locator(
          '[title="Удалить"], [data-qa="pt-filterItemTemplate__close"], [data-qa="SelectedCollection__item__cross"]',
        ),
      ).toHaveCount(0);

      await selectMarkingGroup(panel, page, 'Бакалея');
      await expect(markingRow.getByText('Бакалея', { exact: true })).toBeVisible();
      await expect(markingRow.getByText('Все группы', { exact: true })).toBeHidden();

      await fillSelectionName(panel, selectionName);
      selectionMayExist = true;
      await saveSelectionForm(page, panel, selectionName);

      await expectSelectionResults(
        page,
        selectionName,
        ['Тандер, АО'],
        ['Вкусвилл, АО', 'Газпром, ПАО'],
      );

      // Сохранённая выборка появляется в списке.
      await closeSelectionCard(page);
      const savedRow = selectionRow(page, selectionName);
      await expect(savedRow).toBeVisible({ timeout: 30_000 });

      // Открываем выборку из списка и удаляем через меню «⋮» → «Удалить».
      await savedRow.getByText(selectionName, { exact: true }).click();
      await expect(
        page.locator('[data-qa="SelectionCard-Popup__name"]:visible').filter({ hasText: selectionName }),
      ).toBeVisible({ timeout: 30_000 });
      await deleteSelectionFromOpenCard(page);
      selectionMayExist = false;

      await expectSelectionAbsent(page, selectionName);
    } finally {
      if (selectionMayExist) {
        await deleteSelectionByName(page, selectionName).catch((error) => {
          console.warn(`[cleanup] не удалось удалить выборку «${selectionName}»: ${error}`);
        });
      }
      await discardSelectionForm(page).catch((error) => {
        console.warn(`[cleanup] не удалось закрыть форму выборки: ${error}`);
      });
    }
  });

  /**
   * TC-CHZ-002: если в «Спецреестрах» выбрано только «Факт взятки»
   * (без «Регистрация в Честном знаке»), строка MarkingGroups не появляется.
   * Форма не сохраняется.
   */
  test('TC-CHZ-002: «Факт взятки» без «Регистрация в Честном знаке» — строка MarkingGroups отсутствует', async ({
    page,
  }) => {
    try {
      await openSegmentsPage(page);
      const panel = await openNewSelectionForm(page);

      await selectSpecRegister(panel, page, 'Факт взятки');

      const specRow = panel.locator('tr[data-id="SpecRegister"]');
      await expect(specRow).toBeVisible();
      await expect(
        specRow.locator('[data-qa="SelectedCollection__item"]').filter({ hasText: 'Факт взятки' }),
      ).toBeVisible();

      await expect(panel.locator('tr[data-id="MarkingGroups"]')).toHaveCount(0);
      await expect(panel.locator('tr.pt-filterItemTemplate')).toHaveCount(1);
    } finally {
      await discardSelectionForm(page).catch((error) => {
        console.warn(`[cleanup] не удалось закрыть форму выборки: ${error}`);
      });
    }
  });

  /**
   * TC-CHZ-003: при выбранной «Регистрация в Честном знаке» строка
   * MarkingGroups есть. Снятие крестика у значения «Регистрация в Честном
   * знаке» убирает MarkingGroups, строка «Спецреестры» остаётся с
   * плейсхолдером «Выберите значения». Форма не сохраняется.
   */
  test('TC-CHZ-003: снятие крестика со значения «Регистрация в Честном знаке» убирает MarkingGroups, строка «Спецреестры» остаётся', async ({
    page,
  }) => {
    try {
      await openSegmentsPage(page);
      const panel = await openNewSelectionForm(page);

      await selectSpecRegister(panel, page, 'Регистрация в Честном знаке');

      const specRow = panel.locator('tr[data-id="SpecRegister"]');
      const markingRow = panel.locator('tr[data-id="MarkingGroups"]');

      await expect(markingRow).toBeVisible();

      const chip = specRow
        .locator('[data-qa="SelectedCollection__item"]')
        .filter({ hasText: 'Регистрация в Честном знаке' });
      await expect(chip).toBeVisible();

      const cross = chip.locator('[data-qa="SelectedCollection__item__cross"]');
      await expect(cross).toHaveCount(1);
      await expect(cross).toHaveAttribute('title', 'Удалить');
      await cross.click();

      await expect(chip).toBeHidden({ timeout: 30_000 });
      await expect(markingRow).toHaveCount(0, { timeout: 30_000 });

      await expect(specRow).toBeVisible();
      await expect(specRow.getByText('Выберите значения', { exact: true })).toBeVisible();
    } finally {
      await discardSelectionForm(page).catch((error) => {
        console.warn(`[cleanup] не удалось закрыть форму выборки: ${error}`);
      });
    }
  });

  /**
   * TC-CHZ-004: при выбранной «Регистрация в Честном знаке» строка
   * MarkingGroups есть. Удаление всего фильтра «Спецреестры» кнопкой
   * pt-filterItemTemplate__close (появляется при ховере) убирает обе строки.
   * Форма не сохраняется.
   */
  test('TC-CHZ-004: удаление всего фильтра «Спецреестры» кнопкой закрытия убирает обе строки (SpecRegister и MarkingGroups)', async ({
    page,
  }) => {
    try {
      await openSegmentsPage(page);
      const panel = await openNewSelectionForm(page);

      await selectSpecRegister(panel, page, 'Регистрация в Честном знаке');

      const specRow = panel.locator('tr[data-id="SpecRegister"]');
      const markingRow = panel.locator('tr[data-id="MarkingGroups"]');

      await expect(markingRow).toBeVisible();

      const closeButton = specRow.locator('[data-qa="pt-filterItemTemplate__close"]');
      await expect(closeButton).toHaveCount(1);
      await expect(closeButton).toBeHidden();

      await specRow.hover();
      await expect(closeButton).toBeVisible({ timeout: 15_000 });
      await closeButton.click();

      await expect(specRow).toHaveCount(0, { timeout: 30_000 });
      await expect(markingRow).toHaveCount(0, { timeout: 30_000 });
      await expect(panel.locator('tr.pt-filterItemTemplate')).toHaveCount(0);
    } finally {
      await discardSelectionForm(page).catch((error) => {
        console.warn(`[cleanup] не удалось закрыть форму выборки: ${error}`);
      });
    }
  });
});
