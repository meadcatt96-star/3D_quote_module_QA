import { test, expect } from '@playwright/test';

test('F-01 Quote page displays all form fields', { tag: '@smoke' }, async ({ page }) => {
  
  await page.goto('/3d-quote');

  await expect(page.getByRole('heading', { name: 'Získejte cenovou nabídku', level: 1 })).toBeVisible(); 
  await expect(page.getByText('Nahrajte STL soubor a získáte okamžitou orientační cenu')).toBeVisible(); 

  await expect(page.getByLabel('Jméno *')).toBeVisible(); 
  await expect(page.getByLabel('E-mail *')).toBeVisible(); 
  await expect(page.getByLabel('Telefon')).toBeVisible(); 
  await expect(page.getByLabel('Počet kusů')).toBeVisible(); 
  await expect(page.getByLabel('Materiál')).toBeVisible(); 
  await expect(page.getByLabel('Barva')).toBeVisible(); 
  await expect(page.getByLabel('STL soubor (volitelné)')).toBeVisible(); 
  await expect(page.getByLabel('Popis Vašeho záměru')).toBeVisible();

  await expect(page.locator('#name')).toHaveAttribute('required', 'required'); // name is required
  await expect(page.locator('#email')).toHaveAttribute('required', 'required'); // email is required
  await expect(page.locator('#quantity')).toHaveValue('1'); 
  await expect(page.locator('#stl_file')).toHaveAttribute('accept', '.stl'); 

  await expect(page.locator('#material_id option')).toHaveText([ 
    // A drop-down is two kinds of elements: the <select> box and an <option> element inside it for each choice
    // In CSS, a space between two parts means “inside”. So #material_id option reads as “all <option> elements inside the element with id material_id”.
    '-- vyberte materiál --', 
    'PLA', 
    'ABS', 
    'TPU', 
    'TPU Ninja 2600', 
    'Resin', 
    'PETG', 
    'PPC', 
  ]); 

  await expect(page.getByText('Dodatečné zpracování (volitelné)')).toBeVisible(); 
  await expect(page.getByLabel('Broušení')).toBeVisible(); 
  await expect(page.getByLabel('Broušení')).not.toBeChecked(); 

  await expect(page.getByText('Pro automatický výpočet ceny vyberte materiál.')).toBeVisible(); 
  await expect(page.getByText('Max. 100 MB, formát .stl.')).toBeVisible(); 
  await expect(page.getByPlaceholder('Pokud nemáte STL soubor, popište prosím, co byste chtěli nechat vytisknout.')).toBeVisible(); 

  await expect(page.getByRole('button', { name: 'Odeslat poptávku' })).toBeVisible(); 
}); 