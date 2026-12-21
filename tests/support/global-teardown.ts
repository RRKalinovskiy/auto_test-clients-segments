import { chromium } from '@playwright/test';
import { existsSync } from 'node:fs';
import { RUN_META_PATH, STORAGE_STATE } from './constants';
import {
  deleteSelectionByName,
  listSelectionNamesByPrefix,
  openSegmentsPage,
  readRunMeta,
} from './selections';

/**
 * Подчищает выборки, оставшиеся после прогона (например, если тест упал
 * до удаления). Работает только с выборками, название которых начинается
 * с префикса текущего runId: «АТ Группы ЧЗ <runId>».
 */
export default async function globalTeardown(): Promise<void> {
  if (!existsSync(RUN_META_PATH)) {
    console.log('[teardown] run-meta.json не найден — очистка не требуется');
    return;
  }
  if (!existsSync(STORAGE_STATE)) {
    console.warn('[teardown] нет сохранённой сессии — проверка остатков пропущена');
    return;
  }

  const meta = readRunMeta();
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({
      storageState: STORAGE_STATE,
      viewport: { width: 1440, height: 900 },
      locale: 'ru-RU',
      timezoneId: 'Europe/Moscow',
      ignoreHTTPSErrors: true,
    });
    const page = await context.newPage();

    await openSegmentsPage(page);

    let deleted = 0;
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const names = await listSelectionNamesByPrefix(page, meta.selectionPrefix);
      if (names.length === 0) break;
      const name = names[0];
      console.log(`[teardown] удаляю оставшуюся выборку: ${name}`);
      await deleteSelectionByName(page, name);
      deleted += 1;
    }

    await openSegmentsPage(page);
    const leftovers = await listSelectionNamesByPrefix(page, meta.selectionPrefix);
    if (leftovers.length > 0) {
      throw new Error(
        `[teardown] остались выборки с префиксом «${meta.selectionPrefix}»: ${leftovers.join(', ')}`,
      );
    }
    console.log(
      `[teardown] очистка подтверждена: выборок с префиксом «${meta.selectionPrefix}» нет` +
        ` (удалено в teardown: ${deleted})`,
    );
  } finally {
    await browser.close();
  }
}
