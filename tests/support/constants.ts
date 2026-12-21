import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** Стенд CRM, на котором расположены выборки клиентов. */
export const APP_ORIGIN = 'https://test-crm.saby.ru';
export const APP_HOST = new URL(APP_ORIGIN).hostname;

/** Страница списка выборок. */
export const SEGMENTS_URL = `${APP_ORIGIN}/page/clients-segments`;

/**
 * SSO-страница входа. После успешной авторизации Saby может показать шаг
 * «Настройка безопасности» с кнопкой «Пропустить» — его обрабатывает auth.ts.
 */
export const AUTH_URL =
  'https://test-sso.saby.ru/auth-online/test-crm.saby.ru/?ret=test-crm.saby.ru/page/clients-segments';

/** Корень проекта (нужен для .env, сессии и run-meta). */
export const PROJECT_ROOT = resolve(__dirname, '../..');

/**
 * Подхватываем локальный `.env` (файл в .gitignore), чтобы не хранить
 * учётные данные в репозитории. Переменные окружения имеют приоритет.
 */
function loadLocalEnv(): void {
  const envPath = resolve(PROJECT_ROOT, '.env');
  if (!existsSync(envPath)) return;
  for (const line of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

loadLocalEnv();

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(
      `Не задана переменная ${name}. Создайте .env по .env.example или задайте ${name} в окружении.`,
    );
  }
  return value;
}

/** Учётные данные стенда задаются только через .env / окружение. */
export const LOGIN = requireEnv('SABY_LOGIN');
export const PASSWORD = requireEnv('SABY_PASSWORD');

/** Файл сессии, который создаётся в global-setup и используется тестами. */
export const STORAGE_STATE = resolve(PROJECT_ROOT, 'playwright/.auth/user.json');

/** Метаданные прогона (runId) для тестов и global-teardown. */
export const RUN_META_PATH = resolve(PROJECT_ROOT, 'test-results/run-meta.json');

/**
 * Общий префикс названий создаваемых выборок.
 * Полное имя: «АТ Группы ЧЗ <runId> <суффикс сценария>».
 */
export const SELECTION_PREFIX = 'АТ Группы ЧЗ';
