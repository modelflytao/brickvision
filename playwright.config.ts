import { chromium, defineConfig, devices } from '@playwright/test'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

const edge = join(process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)', 'Microsoft', 'Edge', 'Application', 'msedge.exe')
const executable = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ??
  (!existsSync(chromium.executablePath()) && process.platform === 'win32' && existsSync(edge) ? edge : undefined)

const chromiumLaunch = {
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  ...(executable ? { executablePath: executable } : {}),
}

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 2,
  timeout: 120_000,
  expect: { timeout: 10_000 },
  retries: 0,
  outputDir: 'output/playwright/test-results',
  reporter: [['list'], ['json', { outputFile: 'output/playwright/results.json' }], ['html', { outputFolder: 'output/playwright/report', open: 'never' }]],
  use: { baseURL: 'http://127.0.0.1:3100', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], launchOptions: chromiumLaunch } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'mobile-chromium', use: { ...devices['Pixel 7'], launchOptions: chromiumLaunch } },
  ],
  webServer: {
    command: 'node node_modules/next/dist/bin/next start -p 3100',
    url: 'http://127.0.0.1:3100',
    reuseExistingServer: false,
    timeout: 30_000,
  },
})
