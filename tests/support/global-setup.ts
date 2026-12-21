import { chromium } from '@playwright/test';
import { randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { login } from './auth';
import {
  LOGIN,
  PASSWORD,
  PROJECT_ROOT,
  RUN_META_PATH,
  SELECTION_PREFIX,
  STORAGE_STATE,
} from './constants';
import type { RunMeta } from './selections';

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/**
 * Уникальный идентификатор прогона: дата-время + случайный хвост.
 * Пример: 261221-163500-a1b2c3.
 */
function createRunId(): string {
  const now = new Date();
  const date = `${String(now.getFullYear()).slice(-2)}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  const time = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const random = randomBytes(3).toString('hex');
  return `${date}-${time}-${random}`;
}

/**
 * Готовит прогон:
 * 1. Генерирует runId и сохраняет метаданные в test-results/run-meta.json
 *    (тесты и global-teardown используют один и тот же runId).
 * 2. Логинится через SSO и сохраняет сессию в playwright/.auth/user.json.
 */
export default async function globalSetup(): Promise<void> {
  mkdirSync(dirname(STORAGE_STATE), { recursive: true });
  mkdirSync(dirname(RUN_META_PATH), { recursive: true });

  const runId = createRunId();
  const meta: RunMeta = {
    runId,
    selectionPrefix: `${SELECTION_PREFIX} ${runId}`,
    createdAt: new Date().toISOString(),
  };
  writeFileSync(RUN_META_PATH, `${JSON.stringify(meta, null, 2)}\n`, 'utf8');
  console.log(`[setup] runId=${runId}`);
  console.log(`[setup] префикс выборок прогона: «${meta.selectionPrefix}»`);

  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      locale: 'ru-RU',
      timezoneId: 'Europe/Moscow',
      ignoreHTTPSErrors: true,
    });
    const page = await context.newPage();

    try {
      await login(page, { login: LOGIN, password: PASSWORD });
      await page
        .locator('.sabyPage-MainLayout__workspaceWrapper')
        .waitFor({ state: 'visible', timeout: 60_000 })
        .catch(() => undefined);
      await page.locator('[data-qa="sabyPage-addButton"]').waitFor({ state: 'visible', timeout: 60_000 });
    } catch (error) {
      await page
        .screenshot({
          path: resolve(PROJECT_ROOT, 'test-results/global-setup-failure.png'),
          fullPage: true,
        })
        .catch(() => undefined);
      throw error;
    }

    await context.storageState({ path: STORAGE_STATE });
    console.log(`[setup] сессия сохранена: ${STORAGE_STATE}`);
  } finally {
    await browser.close();
  }
}
