// Pruebas de la demo estática (npm run test:demo): compila dist-demo/ y la recorre sin servidor de API.
import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.DEMO_PORT) || 4318;

export default defineConfig({
  testDir: 'tests/demo',
  timeout: 30_000,
  expect: { timeout: 8_000 },
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'off',
    locale: 'es-MX',
    timezoneId: 'America/Monterrey',
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
  webServer: {
    command: `node scripts/build-demo.js && node tests/demo/serve.js ${PORT}`,
    url: `http://127.0.0.1:${PORT}/`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
  projects: [
    { name: 'escritorio', use: { ...devices['Desktop Chrome'] } },
    { name: 'movil', use: { ...devices['Pixel 7'] } },
  ],
});
