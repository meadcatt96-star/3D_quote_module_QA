// @ts-check
import { defineConfig, devices } from '@playwright/test';

/**
 * Read environment variables from file.
 * https://github.com/motdotla/dotenv
 */
// import dotenv from 'dotenv';
// import path from 'path';
// dotenv.config({ path: path.resolve(__dirname, '.env') });

/**
 * @see https://playwright.dev/docs/test-configuration
 */
export default defineConfig({
  testDir: './tests',
  /* Run tests in files in parallel */
  fullyParallel: false,
  /* Fail the build on CI if you accidentally left test.only in the source code. */
  // forbidOnly: !!process.env.CI,
  /* Retry on CI only */
  // retries: process.env.CI ? 2 : 0,
  /* Opt out of parallel tests on CI. */
  //workers: process.env.CI ? 1 : undefined,
  /* Reporter to use. See https://playwright.dev/docs/test-reporters */
  workers: 1, // one browser at a time: the local Odoo server handles that best
  retries: 0, // no automatic retries: we want to see every failure
  reporter: [['list'], ['html', { open: 'never' }]], // results in the terminal + an HTML report
  use: { // settings for every test
    baseURL: 'http://localhost:8069', // page.goto('/3d-quote') then opens the local Odoo
    screenshot: 'only-on-failure', // take a screenshot when a test fails
    video: 'retain-on-failure', // keep a video only for failed tests
    trace: 'retain-on-failure', // keep a trace only for failed tests
  },

  /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */


  /* Configure projects for major browsers */

  // grep / grepInvert filter tests by their tags: the phone project runs only @mobile tests, and the desktop project runs everything else.
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] }, grepInvert: /@mobile/ // desktop: all tests except mobile-only ones
    },

    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'] }, grepInvert: /@mobile/
    },

    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'] }, grepInvert: /@mobile/
    },

    // Test against mobile viewports. 
    {
        name: 'Mobile Chrome',
        use: { ...devices['Pixel 7'] }, grep: /@mobile/ // phone (Pixel 7 screen, touch): only tests tagged @mobile
    },
    // {
    //   name: 'Mobile Safari',
    //   use: { ...devices['iPhone 12'] },
    // },

    /* Test against branded browsers. */
    // {
    //   name: 'Microsoft Edge',
    //   use: { ...devices['Desktop Edge'], channel: 'msedge' },
    // },
    // {
    //   name: 'Google Chrome',
    //   use: { ...devices['Desktop Chrome'], channel: 'chrome' },
    // },
  ],

  /* Run your local dev server before starting the tests */
  // webServer: {
  //   command: 'npm run start',
  //   url: 'http://localhost:3000',
  //   reuseExistingServer: !process.env.CI,
  // },
});

