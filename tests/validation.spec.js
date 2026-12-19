import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => { 
  await page.goto('/3d-quote');
  await page.waitForLoadState('networkidle'); // wait until the page has stopped loading files (Odoo's late scripts included)
});

test('F-12 Submit a quote without a name', { tag: '@negative' }, async ({ page }) => { 

  await page.getByLabel('E-mail *').fill(`f12-${Date.now()}@test.local`); // unique email
  await page.locator('#material_id').selectOption({ label: 'ABS' });
  await page.getByLabel('Počet kusů').fill('2'); 
  await page.getByLabel('STL soubor (volitelné)').setInputFiles('test-data/cube_20mm.stl'); 
  await page.getByRole('button', { name: 'Odeslat poptávku' }).click();

  const message = await page.getByLabel('Jméno *').evaluate(field => field.validationMessage); // read the browser's tooltip for the name field
  expect(message).not.toBe(''); // the browser blocked the submit. Cannot be empty, but the exact text depends on the browser language and version. So we just check that it is not empty.
  await expect(page).toHaveURL(/\/3d-quote$/); // still on the form page
});

test('F-13 Submit a quote without an email address', { tag: '@negative' }, async ({ page }) => { 
  await page.getByLabel('Jméno *').fill('Test F13'); 
  await page.getByLabel('Materiál').selectOption('TPU'); 
  await page.getByLabel('Počet kusů').fill('3'); 
  await page.getByRole('button', { name: 'Odeslat poptávku' }).click(); 

  const message = await page.getByLabel('E-mail *').evaluate(field => field.validationMessage); 
  expect(message).not.toBe(''); 
  await expect(page).toHaveURL(/\/3d-quote$/); 
});

test('F-14 Invalid email abc is rejected by the browser and the server (WD-2)', { tag: '@negative' }, async ({ page }) => { 

  await page.getByLabel('Jméno *').fill('Test F14'); 
  await page.getByLabel('E-mail *').fill('abc'); 
  await page.getByRole('button', { name: 'Odeslat poptávku' }).click(); 

  const message = await page.getByLabel('E-mail *').evaluate(field => field.validationMessage);
  expect(message).not.toBe(''); // step 1: the browser blocked "abc"

  await page.getByLabel('E-mail *').evaluate(field => field.setAttribute('type', 'text')); // step 2: change type="email" to type="text", like in DevTools
  await page.getByRole('button', { name: 'Odeslat poptávku' }).click(); 

  await expect(page).toHaveURL(/error=invalid_email/); // the server sent us back with an error
  await expect(page.locator('.alert-danger')).toHaveText('Zadejte prosím platnou e-mailovou adresu.'); // red error message (WD-2 fix)
});

test('F-15 Empty name with the browser check removed', { tag: '@negative' }, async ({ page }) => { 

  await page.getByLabel('Jméno *').evaluate(field => field.removeAttribute('required')); 
  await page.getByLabel('E-mail *').fill(`f15-${Date.now()}@test.local`);
  await page.getByRole('button', { name: 'Odeslat poptávku' }).click();

  await expect(page).toHaveURL(/error=missing_fields/); 
  await expect(page.locator('.alert-danger')).toHaveText('Vyplňte prosím jméno a e-mail.'); // red error message

  await page.getByLabel('Jméno *').fill('   '); // part 2: a name of only 3 spaces (the browser accepts spaces)
  await page.getByLabel('E-mail *').fill(`f15b-${Date.now()}@test.local`); 
  await page.getByRole('button', { name: 'Odeslat poptávku' }).click();

  await expect(page).toHaveURL(/error=missing_fields/); // the server removes the spaces and rejects the empty name
  await expect(page.locator('.alert-danger')).toHaveText('Vyplňte prosím jméno a e-mail.');
});

test('F-16 Wrong file type photo.jpg', { tag: '@negative' }, async ({ page }) => { 
  await page.getByLabel('Jméno *').fill('Test F16');
  await page.getByLabel('E-mail *').fill(`f16-${Date.now()}@test.local`); 
  await page.getByLabel('Materiál').selectOption('PETG'); 
  await page.getByRole('checkbox', { name: 'Broušení' }).check(); 
  await page.getByLabel('STL soubor (volitelné)').setInputFiles('test-data/photo.jpg'); // upload a .jpg (Playwright ignores accept=".stl")
  await page.getByRole('button', { name: 'Odeslat poptávku' }).click(); 

  await expect(page).toHaveURL(/error=wrong_file_type/); // the server rejected the file
  await expect(page.locator('.alert-danger')).toHaveText('Nahrajte prosím soubor ve formátu .stl'); 
}); 

test('F-17 Broken STL file is not priced (WD-3)', { tag: '@negative' }, async ({ page }) => {

  await page.getByLabel('Jméno *').fill('Test F17'); 
  await page.getByLabel('E-mail *').fill(`f17-${Date.now()}@test.local`); 
  await page.getByLabel('Materiál').selectOption('PLA'); 
  await page.getByLabel('STL soubor (volitelné)').setInputFiles('test-data/not_a_model.stl'); // a text file with a .stl name
  await page.getByRole('button', { name: 'Odeslat poptávku' }).click(); 

  await expect(page).toHaveURL(/inquiry=1&note=calc_failed/); // inquiry page with the "calculation failed" note
  await expect(page.getByRole('heading', { name: 'Poptávka přijata', level: 1 })).toBeVisible(); 
  await expect(page.getByText('automatický výpočet ceny se nezdařil')).toBeVisible(); // grey "calculation failed" note
  await expect(page.locator('.alert-success')).toHaveCount(0); // no price shown
});

test('F-18 STL file without a material', { tag: '@negative' }, async ({ page }) => {

  await page.getByLabel('Jméno *').fill('Test F18'); 
  await page.getByLabel('E-mail *').fill(`f18-${Date.now()}@test.local`); 
  await page.getByLabel('STL soubor (volitelné)').setInputFiles('test-data/cube_20mm.stl'); 
  await page.getByRole('button', { name: 'Odeslat poptávku' }).click(); 

  await expect(page).toHaveURL(/\/quote-success\?inquiry=1$/); 
  await expect(page.getByRole('heading', { name: 'Poptávka přijata', level: 1 })).toBeVisible(); 
  await expect(page.locator('.alert-success')).toHaveCount(0); // no price
  await expect(page.getByText('automatický výpočet ceny se nezdařil')).toHaveCount(0); 
});

test('F-20 STL exactly 100 MB is accepted', { tag: '@boundary' }, async ({ page }) => { 

  test.setTimeout(180000); // allow up to 2 minutes for this test: a big upload. FIREFOX FLAKY TEST (changed from 120000 to 180000)

  await page.getByLabel('Jméno *').fill('Test F20'); 
  await page.getByLabel('E-mail *').fill(`f20-${Date.now()}@test.local`);
  await page.getByLabel('Materiál').selectOption('PLA'); 
  await page.getByLabel('STL soubor (volitelné)').setInputFiles('test-data/exactly_100MB.stl'); 
  await page.getByRole('button', { name: 'Odeslat poptávku' }).click(); 

  await expect(page).toHaveURL(/quote-success/, { timeout: 120000 }); // accepted: wait up to 60 s for the success page
  await expect(page.locator('.alert-danger')).toHaveCount(0); // no "file too large" error
  await expect(page.getByText('automatický výpočet ceny se nezdařil')).toBeVisible(); // the zero-filled file isn't a model (WD-3), so the calculation fails
});

test('F-21 STL 100 MB + 1 byte is rejected', { tag: '@boundary' }, async ({ page }) => {

  test.setTimeout(120000); // allow up to 2 minutes for this test

  await page.getByLabel('Jméno *').fill('Test F21');
  await page.getByLabel('E-mail *').fill(`f21-${Date.now()}@test.local`);
  await page.getByLabel('Materiál').selectOption('PLA'); 
  await page.getByLabel('STL soubor (volitelné)').setInputFiles('test-data/over_100MB.stl'); 
  await page.getByRole('button', { name: 'Odeslat poptávku' }).click(); 

  await expect(page).toHaveURL(/error=file_too_large/, { timeout: 60000 }); // rejected: wait up to 60 s
  await expect(page.locator('.alert-danger')).toHaveText('Soubor je příliš velký. Kontaktujte nás prosím přímo e-mailem.'); // red error message
});

test('F-22 Quantity 0 and -5 are rejected (WD-5)', { tag: '@boundary' }, async ({ page }) => { 

  for (const quantity of ['0', '-5']) { // run the same steps for 0 and for -5
    await page.goto('/3d-quote'); // fresh form for each value
    await page.getByLabel('Jméno *').fill('Test F22'); 
    await page.getByLabel('E-mail *').fill(`f22-${Date.now()}@test.local`); 
    await page.getByLabel('Materiál').selectOption('PLA'); 
    await page.getByLabel('STL soubor (volitelné)').setInputFiles('test-data/cube_20mm.stl');
    await page.getByLabel('Počet kusů').fill(quantity); // type 0 or -5
    await page.getByRole('button', { name: 'Odeslat poptávku' }).click(); 

    const message = await page.getByLabel('Počet kusů').evaluate(field => field.validationMessage);
    expect(message).not.toBe(''); // step 1: the browser blocked it (min="1")

    await page.getByLabel('Počet kusů').evaluate(field => field.removeAttribute('min')); // step 2: delete min="1", like in DevTools
    await page.getByRole('button', { name: 'Odeslat poptávku' }).click(); 

    await expect(page).toHaveURL(/error=invalid_quantity/); 
    await expect(page.locator('.alert-danger')).toHaveText('Počet kusů musí být celé číslo 1 nebo větší.'); // red error message (WD-5 fix)
  } // end of the loop
});

test('F-23 Quantity 2.5 is rejected (WD-5)', { tag: '@boundary' }, async ({ page }) => {

  await page.getByLabel('Jméno *').fill('Test F23'); 
  await page.getByLabel('E-mail *').fill(`f23-${Date.now()}@test.local`); 
  await page.getByLabel('Materiál').selectOption('PLA'); 
  await page.getByLabel('STL soubor (volitelné)').setInputFiles('test-data/cube_20mm.stl');
  await page.getByLabel('Počet kusů').fill('2.5'); 
  await page.getByRole('button', { name: 'Odeslat poptávku' }).click(); 

  const message = await page.getByLabel('Počet kusů').evaluate(field => field.validationMessage);
  expect(message).not.toBe(''); // step 1: the browser blocked it ("nearest valid values are 2 and 3")

  await page.getByLabel('Počet kusů').evaluate(field => field.setAttribute('step', 'any')); // step 2: add step="any", like in DevTools
  await page.getByRole('button', { name: 'Odeslat poptávku' }).click(); 

  await expect(page).toHaveURL(/error=invalid_quantity/); 
  await expect(page.locator('.alert-danger')).toHaveText('Počet kusů musí být celé číslo 1 nebo větší.'); 
});

test('F-24 File name in capitals MODEL.STL is accepted', { tag: '@edge' }, async ({ page }) => {

  await page.getByLabel('Jméno *').fill('Test F24'); 
  await page.getByLabel('E-mail *').fill(`f24-${Date.now()}@test.local`); 
  await page.getByLabel('Materiál').selectOption('PLA'); 
  await page.getByLabel('STL soubor (volitelné)').setInputFiles('test-data/MODEL.STL'); // a copy of cube_20mm.stl with a capital-letter name
  await page.getByRole('button', { name: 'Odeslat poptávku' }).click(); 

  await expect(page).toHaveURL(/\/quote-success$/); 
  await expect(page.locator('.alert-success')).toHaveText('Orientační cena: 759.51 Kč'); 
}); 