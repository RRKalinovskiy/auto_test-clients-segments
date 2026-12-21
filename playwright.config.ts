import { defineConfig, devices } from '@playwright/test';
import { APP_ORIGIN, STORAGE_STATE } from './tests/support/constants';

/**
 * АТ для пункта чек-листа «Группы товаров честного знака»
 * (проект «Фильтры в выборках», CRM Выборки, стенд test-crm.saby.ru).
 *
 * Один воркер: тесты работают с общим пользователем и списком выборок,
 * параллельный запуск может влиять на видимость строк и порядок очистки.
 */
export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  timeout: 180_000,
  reporter: [['list'], ['html', { open: 'never' }]],
  globalSetup: './tests/support/global-setup.ts',
  globalTeardown: './tests/support/global-teardown.ts',

  expect: {
    timeout: 30_000,
  },

  use: {
    baseURL: APP_ORIGIN,
    storageState: STORAGE_STATE,
    viewport: { width: 1440, height: 900 },
    locale: 'ru-RU',
    timezoneId: 'Europe/Moscow',
    ignoreHTTPSErrors: true,
    actionTimeout: 30_000,
    navigationTimeout: 90_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
  },

  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
      },
    },
  ],
});
