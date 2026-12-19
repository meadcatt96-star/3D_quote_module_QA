import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => { 
  await page.goto('/3d-quote');
  await page.waitForLoadState('networkidle'); // wait until the page has stopped loading files (Odoo's late scripts included)
  
});

test('F-02 Form without STL file creates a manual inquiry', { tag: '@smoke' }, async ({ page }) => { 
  const email = `f02-${Date.now()}@test.local`; // unique email, so every run creates a new request

  await page.locator('#name').fill('Test F02');
  await page.locator('#email').fill(email);
  await page.locator('#description').fill('Dobrý den, chtěl bych kryt na iPhone na míru.');
  await page.getByRole('button', { name: 'Odeslat poptávku' }).click(); // submit

  await expect(page).toHaveURL(/\/quote-success\?inquiry=1$/);
  await expect(page.getByRole('heading', { name: 'Poptávka přijata', level: 1 })).toBeVisible(); 
  await expect(page.getByText('Děkujeme za Vaši poptávku. Brzy se Vám ozveme e-mailem nebo telefonicky.')).toBeVisible(); // confirmation text
  await expect(page.locator('.alert-success')).toHaveCount(0); // no green price box
  await expect(page.getByText('automatický výpočet ceny se nezdařil')).toHaveCount(0); // no "calculation failed" note
});

test('F-03 STL file with material gives an instant price', { tag: '@smoke' }, async ({ page }) => {
  const email = `f03-${Date.now()}@test.local`;

  await page.locator('#name').fill('Test F03'); 
  await page.locator('#email').fill(email);
  await page.locator('#material_id').selectOption({ label: 'PLA' });
  await page.locator('#stl_file').setInputFiles('test-data/cube_20mm.stl'); // upload the 20 mm cube
  await page.getByRole('button', { name: 'Odeslat poptávku' }).click(); // submit the form

  await expect(page).toHaveURL(/\/quote-success$/);
  await expect(page.getByRole('heading', { name: 'Děkujeme!', level: 1 })).toBeVisible(); 
  await expect(page.locator('.alert-success')).toHaveText('Orientační cena: 759.51 Kč'); // price in the green box
  await expect(page.getByText('Podrobnosti jsme Vám zaslali e-mailem.')).toBeVisible(); // "details sent by email" text
}); 

const priceCases = [ // list of price tests: one object = one test
  { id: 'F-06', title: 'Price for a 20 mm PLA cube, quantity 1', file: 'cube_20mm.stl', material: 'PLA', quantity: '1', postProcessing: false, price: '759.51' }, 
  { id: 'F-07', title: 'Price for a 50 mm PLA cube', file: 'cube_50mm.stl', material: 'PLA', quantity: '1', postProcessing: false, price: '805.59' }, 
  { id: 'F-08', title: 'Quantity 3', file: 'cube_20mm.stl', material: 'PLA', quantity: '3', postProcessing: false, price: '1123.53' }, 
  { id: 'F-09', title: 'Resin material', file: 'cube_20mm.stl', material: 'Resin', quantity: '1', postProcessing: false, price: '1021.38' }, 
  { id: 'F-10', title: 'Quotation with post-processing', file: 'cube_20mm.stl', material: 'Resin', quantity: '1', postProcessing: true, price: '1681.38' }, // resin + Broušeni
]; // end of the list

test.describe('Price calculation', () => { 

  for (const item of priceCases) { // repeat the test below for every object in the list
    test(`${item.id} ${item.title}`, async ({ page }) => { // test name, e.g. "F-06 Price for a 20 mm PLA cube, quantity 1"

      await page.locator('#name').fill(`Test ${item.id}`); // name, e.g. "Test F-06"
      await page.locator('#email').fill(`${item.id.toLowerCase()}-${Date.now()}@test.local`); // unique email, e.g. f-06-1734...@test.local
      await page.locator('#quantity').fill(item.quantity); 
      await page.locator('#material_id').selectOption({ label: item.material });

      if (item.postProcessing) { // only when the test needs post-processing
        await page.getByRole('checkbox', { name: 'Broušení' }).check(); 
      } 
      await page.locator('#stl_file').setInputFiles(`test-data/${item.file}`); // upload the model
      await page.getByRole('button', { name: 'Odeslat poptávku' }).click(); // submit the form

      await expect(page).toHaveURL(/\/quote-success$/); // price page, no price in the URL
      await expect(page.locator('.alert-success')).toHaveText(`Orientační cena: ${item.price} Kč`); // expected price
    }); 
  } // end of the loop
}); 