import { test, expect } from '@playwright/test';

import AxeBuilder from '@axe-core/playwright';

test('NF-01 Quote form loads in under 3 seconds', { tag: '@performance' }, async ({ page }) => { 

  await page.goto('/3d-quote');

  const loadTime = await page.evaluate(() => { // ask the browser for its own timing
    const navigation = performance.getEntriesByType('navigation')[0]; // timing data of this page load
    return Math.round(navigation.loadEventStart - navigation.startTime); // ms from start to "page loaded", like "Load" in DevTools
  });

  test.info().annotations.push({ type: 'Load time', description: `${loadTime} ms` }); // write the time into the HTML report
  expect(loadTime).toBeLessThan(3000); // generous limit: 3 s
});

for (const file of ['cube_20mm.stl', 'cube_50mm.stl']) { // test inside the loop.
  test(`NF-02 Price for ${file} uploades in under 5 seconds`, { tag: '@performance' }, async ({ page }) => { 

    await page.goto('/3d-quote'); 
    await page.getByLabel('Jméno *').fill('Test NF02'); 
    await page.getByLabel('E-mail *').fill(`nf02-${Date.now()}@test.local`); 
    await page.getByLabel('Materiál').selectOption('PLA'); 
    await page.getByLabel('STL soubor (volitelné)').setInputFiles(`test-data/${file}`);
    const start = Date.now(); // remember the time before clicking "Submit"
    await page.getByRole('button', { name: 'Odeslat poptávku' }).click(); 
    await expect(page.locator('.alert-success')).toBeVisible({ timeout: 15000 }); // wait for the price (up to 15 s, so slow results get measured, not cut off)
    const responseTime = Date.now() - start; // how long it took, in ms
    test.info().annotations.push({ type: 'Response time', description: `${responseTime} ms` }); // write it into the report
    expect(responseTime).toBeLessThan(5000);
  }); 
}

test('NF-03 Quote form works on a mobile screen', { tag: '@mobile' }, async ({ page }) => { // playwright.config.js > projects > grep: /@mobile/

  await page.goto('/3d-quote'); 
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute('content', /width=device-width/); // the page tells phones to use their real width

  const sizes = await page.evaluate(() => ({ // measure the page in the browser
    page: document.documentElement.scrollWidth, // full width of the content
    screen: document.documentElement.clientWidth, // width of the visible screen
  }));

  expect(sizes.page).toBeLessThanOrEqual(sizes.screen); // content isn't wider than the screen: no sideways scrolling

  const screenWidth = page.viewportSize().width; // phone screen width in pixels
  // rpresentative sample
  const nameBox = await page.getByLabel('Jméno *').boundingBox(); // position and size of the name field
  expect(nameBox.width).toBeGreaterThan(screenWidth * 0.8); // the field uses at least 80 % of the screen width

  await page.getByLabel('Jméno *').fill('Test NF03'); 
  await page.getByLabel('E-mail *').fill(`nf03-${Date.now()}@test.local`); 
  await page.getByLabel('Materiál').selectOption('PLA');
  await page.getByLabel('STL soubor (volitelné)').setInputFiles('test-data/cube_20mm.stl'); 
  await page.getByRole('button', { name: 'Odeslat poptávku' }).tap(); // tap the button like a finger
  await expect(page.locator('.alert-success')).toHaveText('Orientační cena: 759.51 Kč'); 
});

test('NF-04 Clicking a label focuses its field (WD-11)', { tag: '@accessibility' }, async ({ page }) => {

  await page.goto('/3d-quote'); 

  await page.locator('label[for="name"]').click(); // click the WORD "Jméno *", not the box
  await expect(page.getByLabel('Jméno *')).toBeFocused(); // the cursor is in the name field
  await page.locator('label[for="email"]').click(); 
  await expect(page.getByLabel('E-mail *')).toBeFocused(); 
  await page.locator('label[for="description"]').click(); // 
  await expect(page.getByLabel('Popis Vašeho záměru')).toBeFocused(); 

  await page.getByText('Broušení', { exact: true }).click(); // click the word next to the checkbox
  await expect(page.getByRole('checkbox', { name: 'Broušení' })).toBeChecked(); // the checkbox got ticked
});

test('NF-04 The form can be completed with keyboard', { tag: '@accessibility' }, async ({ page, browserName }) => {

  // Safari's default Tab key skips buttons and checkboxes, only text fields get focus.
  test.skip(browserName === 'webkit', 'Safari skips buttons and checkboxes with Tab by default (macOS setting)');

  await page.goto('/3d-quote');

  await page.getByLabel('Jméno *').focus(); // put the cursor in the first field
  await page.keyboard.type('Test NF04');
  await page.keyboard.press('Tab');

  await expect(page.getByLabel('E-mail *')).toBeFocused(); // now in the email field
  await page.keyboard.type(`nf04-${Date.now()}@test.local`);
  await page.keyboard.press('Tab');

  await expect(page.getByLabel('Telefon')).toBeFocused();
  await page.keyboard.press('Tab');

  await expect(page.getByLabel('Počet kusů')).toBeFocused();
  await page.keyboard.press('Tab');

  await expect(page.getByLabel('Materiál')).toBeFocused();
  await page.keyboard.press('Tab');

  await expect(page.getByLabel('Barva')).toBeFocused();
  await page.keyboard.press('Tab');

  await expect(page.getByRole('checkbox', { name: 'Broušení' })).toBeFocused();
  await page.keyboard.press('Space'); // tick it with the space bar
  await expect(page.getByRole('checkbox', { name: 'Broušení' })).toBeChecked();
  await page.keyboard.press('Tab');

  await expect(page.getByLabel('STL soubor (volitelné)')).toBeFocused();
  await page.keyboard.press('Tab');

  await expect(page.getByLabel('Popis Vašeho záměru')).toBeFocused();
  await page.keyboard.type('Keyboard only');
  await page.keyboard.press('Tab');

  await expect(page.getByRole('button', { name: 'Odeslat poptávku' })).toBeFocused();
  await page.keyboard.press('Enter');

  await expect(page.getByRole('heading', { name: 'Poptávka přijata', level: 1 })).toBeVisible();
});

test('NF-04 Automatic WCAG scan of the quote form (axe-core)', { tag: '@accessibility' }, async ({ page }) => { 

  await page.goto('/3d-quote');

  const results = await new AxeBuilder({ page }) // create the scanner for this page
    .include('#wrap') // scan only the module's part, not Odoo's header and footer
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']) // check WCAG 2.0 and 2.1, levels A and AA
    .analyze(); // run the scan

  const issues = results.violations.map(violation => `${violation.id}: ${violation.help}`); // short readable list of problems
  console.log('Violations:', results.violations.length); // how many rules failed
  console.log('Manual review:', results.incomplete.map(item => `${item.id}: ${item.help}`)); // rules axe couldn't decide
  console.log('Passed:', results.passes.map(item => item.id)); // names of the rules that passed

  expect(issues).toEqual([]); // no WCAG problems (if any exist, the error message lists them)
});

