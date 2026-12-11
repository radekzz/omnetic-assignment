import {defineConfig, devices, type Project} from '@playwright/test';

// Base URL of the frontend. Inside the Playwright Docker image (visual tests) Vite runs in
// the container itself, so the default works there as well.
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? 'http://127.0.0.1:5173';

const projects: Project[] = [
  {
    // Validates real API responses against openapi.yaml. No browser is launched.
    name: 'contract',
    testDir: './e2e/contract',
  },
  {
    name: 'desktop',
    testDir: './e2e',
    testIgnore: ['contract/**', 'visual/**'],
    use: {...devices['Desktop Chrome']},
  },
  {
    name: 'mobile',
    testDir: './e2e',
    testIgnore: ['contract/**', 'visual/**', 'api.spec.ts'],
    use: {...devices['Pixel 7']},
  },
];

// Pixel baselines depend on the OS font stack, so they are only recorded and compared inside
// the pinned Playwright Docker image (`npm run test:visual`). See README.
if (process.env.PLAYWRIGHT_VISUAL === '1') {
  projects.push(
    {name: 'visual-desktop', testDir: './e2e/visual', use: {...devices['Desktop Chrome']}},
    {name: 'visual-mobile', testDir: './e2e/visual', use: {...devices['Pixel 7']}}
  );
}

export default defineConfig({
  testDir: './e2e',
  forbidOnly: Boolean(process.env.CI),
  // In CI a missing baseline is a failure, never silently recorded. `--update-snapshots` overrides.
  updateSnapshots: process.env.CI ? 'none' : 'missing',
  reporter: process.env.CI ? [['list'], ['html', {open: 'never'}]] : 'list',
  snapshotPathTemplate: '{testDir}/__screenshots__/{testFilePath}/{projectName}/{arg}{ext}',
  expect: {toHaveScreenshot: {maxDiffPixelRatio: 0.01, animations: 'disabled'}},
  use: {baseURL, trace: 'retain-on-failure'},
  projects,
  webServer: {
    command: 'npm start -- --host 127.0.0.1 --strictPort',
    url: baseURL,
    reuseExistingServer: !process.env.CI,
  },
});
