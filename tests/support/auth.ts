import { expect, type Page } from '@playwright/test';
import { APP_HOST, AUTH_URL, LOGIN, PASSWORD } from './constants';

export type Credentials = {
  login: string;
  password: string;
};

/**
 * Вход в test-crm.saby.ru через SSO.
 *
 * Шаги:
 * 1. Открываем SSO-форму, вводим логин и отправляем Enter.
 * 2. На шаге пароля вводим пароль и нажимаем кнопку входа.
 * 3. Если появляется шаг «Настройка безопасности» с кнопкой «Пропустить»
 *    (или сразу открывается test-crm) — обрабатываем оба варианта.
 * 4. Дожидаемся перехода на APP_HOST.
 */
export async function login(
  page: Page,
  credentials: Credentials = { login: LOGIN, password: PASSWORD },
): Promise<void> {
  console.log(`[auth] вход: ${credentials.login}`);
  await page.goto(AUTH_URL, { waitUntil: 'domcontentloaded', timeout: 90_000 });

  const loginInput = page.getByRole('textbox').first();
  await loginInput.waitFor({ state: 'visible', timeout: 60_000 });
  await loginInput.click();
  await loginInput.fill(credentials.login);

  // SSO может обрабатывать ввод с задержкой: повторяем Enter, пока не
  // появится поле пароля (web-first ожидание через expect.toPass).
  const passwordInput = page.locator('input[type="password"]:visible').first();
  await expect(async () => {
    if (!(await passwordInput.isVisible().catch(() => false))) {
      if (await loginInput.isVisible().catch(() => false)) {
        await loginInput.press('Enter');
      }
    }
    await expect(passwordInput).toBeVisible({ timeout: 2_500 });
  }).toPass({ timeout: 60_000, intervals: [400, 600, 800, 1_000] });

  await passwordInput.click();
  await passwordInput.fill(credentials.password);

  const signIn = page.locator('[data-qa="auth-AdaptiveLoginForm__signInButton"]').first();
  await expect(signIn).toBeVisible({ timeout: 30_000 });
  await signIn.click();
  console.log('[auth] пароль отправлен, ждём рабочую область test-crm');

  const skipContacts = page.getByText('Пропустить', { exact: true }).filter({ visible: true }).first();
  const outcome = await Promise.race([
    skipContacts
      .waitFor({ state: 'visible', timeout: 90_000 })
      .then(() => 'skip' as const)
      .catch(() => 'skip-timeout' as const),
    page
      .waitForURL((url) => url.hostname === APP_HOST, { timeout: 90_000 })
      .then(() => 'app' as const)
      .catch(() => 'app-timeout' as const),
  ]);

  if (outcome === 'skip') {
    console.log('[auth] пропускаю шаг «Настройка безопасности»');
    await skipContacts.click();
  }

  await page.waitForURL((url) => url.hostname === APP_HOST, { timeout: 90_000 });
  await page.waitForLoadState('domcontentloaded');
  console.log(`[auth] после входа: ${page.url()}`);
}
