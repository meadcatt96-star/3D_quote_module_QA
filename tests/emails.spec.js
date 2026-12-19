import { test, expect } from '@playwright/test';
import fs from 'fs'; // Node's file tool: reads a file from disk (used for the Czech file name)

const MAILPIT = 'http://localhost:8025'; // address of Mailpit and its API
const COMPANY_EMAIL = 'admin@welldone3d.test';



test.beforeEach(async ({ page }) => { 
  await page.goto('/3d-quote');
  await page.waitForLoadState('networkidle'); // wait until the page has stopped loading files (Odoo's late scripts included)
});

test('F-26 Czech characters on the price page and in the email', { tag: '@email' }, async ({ page, request }) => { 

  const email = `f26-${Date.now()}@test.local`; // unique search key in Mailpit

  await page.getByLabel('Jméno *').fill('Žofie Řeháková'); 
  await page.getByLabel('E-mail *').fill(email); 
  await page.getByLabel('Materiál').selectOption('PETG'); 
  await page.getByRole('checkbox', { name: 'Broušení' }).check(); 
  await page.getByLabel('Popis Vašeho záměru').fill('Prosím o černou barvu, ideálně do pátku'); // description 
  await page.getByLabel('STL soubor (volitelné)').setInputFiles({ name: 'křeslo.stl', mimeType: 'application/octet-stream', buffer: fs.readFileSync('test-data/cube_20mm.stl') }); // the cube's content uploaded as "křeslo.stl"
  // mimeType is optional, but without it the file is rejected by Odoo 17. It is a generic type for binary files, and it works for STL files too.
  // buffer is the file's content, read from disk by Node's fs.readFileSync() function. The file name is Czech, but the content is still the cube model.

  await page.getByRole('button', { name: 'Odeslat poptávku' }).click(); 
  await expect(page.locator('.alert-success')).toHaveText('Orientační cena: 1419.59 Kč'); 

  let found = []; // emails found by Mailpit (filled below). let found is used instead of const because the variable is filled later, not now.
  await expect.poll(async () => { // ask Mailpit again and again until the email is there

    const search = await request.get(`${MAILPIT}/api/v1/search?query=${encodeURIComponent('to:' + email)}`); // API: find emails sent to this address
    found = (await search.json()).messages; // the list of found emails
    return found.length; // how many were found
  }, { timeout: 10000 }).toBe(1); // exactly one email, wait at most 10 s

  const mail = await (await request.get(`${MAILPIT}/api/v1/message/${found[0].ID}`)).json(); // API: open that email by its ID
  // found[0] is the first (and only) email in the list. Its ID is used to open it and read its content.

  await page.setContent(mail.HTML, { waitUntil: 'domcontentloaded' }); // show the email's HTML in the browser
  await expect(page.getByText('Dobrý den Žofie Řeháková,', { exact: true })).toBeVisible(); // greeting with correct diacritics
  await expect(page.locator('tr', { hasText: 'Soubor:' })).toHaveText(/Soubor:\s*křeslo\.stl/); // file name with ř shown correctly
  // \s* means "any number of spaces" because the email's HTML has a space between "Soubor:" and the file name, but Mailpit's HTML has a line break there. The regex ignores that difference.
});

test('F-31 Automatic email after an STL quote (WD-6)', { tag: '@email' }, async ({ page, request }) => { 

  const email = `f31-${Date.now()}@test.local`;

  await page.getByLabel('Jméno *').fill('Test F31'); 
  await page.getByLabel('E-mail *').fill(email); 
  await page.getByLabel('Materiál').selectOption('PLA'); 
  await page.getByLabel('STL soubor (volitelné)').setInputFiles('test-data/cube_50mm.stl'); 
  await page.getByRole('button', { name: 'Odeslat poptávku' }).click(); 
  await expect(page.locator('.alert-success')).toHaveText('Orientační cena: 805.59 Kč'); 

  let found = []; 
  await expect.poll(async () => { 
    const search = await request.get(`${MAILPIT}/api/v1/search?query=${encodeURIComponent('to:' + email)}`); 
    found = (await search.json()).messages; 
    return found.length; 
  }, { timeout: 10000 }).toBe(1); 
  const mail = await (await request.get(`${MAILPIT}/api/v1/message/${found[0].ID}`)).json(); // API: open the email

  expect(mail.Subject).toBe('Vaše kalkulace 3D tisku je připravena');
  expect(mail.From.Address).toBe(COMPANY_EMAIL);
  expect(mail.To[0].Address).toBe(email); // recipient = the customer, not ${object.email} (WD-6). To[0] is the first recipient in the list, which is the only one in this case.
  
  for (const internaldata of ['29.84', '48.82', '537.06', '268.53', 'Profit', 'Failure Buffer']) { // internal values of this quote: material, buffer, base cost, profit
    expect(mail.HTML).not.toContain(internaldata); // none of them may appear in the email
  } 

  await page.setContent(mail.HTML, { waitUntil: 'domcontentloaded' }); // show the email in the browser
  await expect(page.getByText('Dobrý den Test F31,', { exact: true })).toBeVisible(); // greeting
  await expect(page.getByText('805.59 Kč', { exact: true })).toBeVisible(); // same price as the page
  await expect(page.getByText('Odhadovaný čas tisku: 0.3 h', { exact: true })).toBeVisible(); // print time
  await expect(page.getByText('Toto je orientační cena na základě nahraného modelu.')).toBeVisible(); // says it's an estimate
});

test('F-32 Automatic confirmation email after an inquiry (WD-6, WD-7)', { tag: '@email' }, async ({ page, request }) => { 

  const email = `f32-${Date.now()}@test.local`;

  await page.getByLabel('Jméno *').fill('Test F32'); 
  await page.getByLabel('E-mail *').fill(email); 
  await page.getByLabel('Popis Vašeho záměru').fill('Potřebuji 3 držáky na kolo.\nBarva černá, do pátku.'); // description on two lines (\n = new line)
  await page.getByRole('button', { name: 'Odeslat poptávku' }).click();
  await expect(page.getByRole('heading', { name: 'Poptávka přijata', level: 1 })).toBeVisible(); 

  let found = []; 
  await expect.poll(async () => { 
    const search = await request.get(`${MAILPIT}/api/v1/search?query=${encodeURIComponent('to:' + email)}`); 
    found = (await search.json()).messages; // the list of found emails
    return found.length; 
  }, { timeout: 10000 }).toBe(1);
  const mail = await (await request.get(`${MAILPIT}/api/v1/message/${found[0].ID}`)).json(); 

  expect(mail.Subject).toBe('Potvrzení přijetí poptávky - WellDone3D'); 
  expect(mail.From.Address).toBe(COMPANY_EMAIL);
  expect(mail.To[0].Address).toBe(email); 

  await page.setContent(mail.HTML, { waitUntil: 'domcontentloaded' }); 
  await expect(page.getByText('Dobrý den Test F32,', { exact: true })).toBeVisible();
  await expect(page.getByText('Váš popis:', { exact: true })).toBeVisible();
  const description = await page.getByText('Potřebuji 3 držáky na kolo.').innerText(); // the description as the reader sees it
  expect(description).toContain('\n'); // still on two lines (WD-7 observation)
  await expect(page.getByText('Jelikož jste nepřiložili STL soubor')).toBeVisible(); 
  await expect(page.getByText('Orientační cena')).toHaveCount(0); 
});

test('F-34 No VAT statement in the quote email (WD-9)', { tag: '@email' }, async ({ page, request }) => { 

  const email = `f34-${Date.now()}@test.local`;

  await page.getByLabel('Jméno *').fill('Test F34'); 
  await page.getByLabel('E-mail *').fill(email);
  await page.getByLabel('Materiál').selectOption('PLA');
  await page.getByLabel('STL soubor (volitelné)').setInputFiles('test-data/cube_50mm.stl');
  await page.getByRole('button', { name: 'Odeslat poptávku' }).click();
  await expect(page.locator('.alert-success')).toHaveText('Orientační cena: 805.59 Kč');

  let found = []; 
  await expect.poll(async () => { 
    const search = await request.get(`${MAILPIT}/api/v1/search?query=${encodeURIComponent('to:' + email)}`); 
    found = (await search.json()).messages; // the list of found emails
    return found.length; 
  }, { timeout: 10000 }).toBe(1);
  const mail = await (await request.get(`${MAILPIT}/api/v1/message/${found[0].ID}`)).json(); 

  expect(mail.Subject).toBe('Vaše kalkulace 3D tisku je připravena'); 
  expect(mail.From.Address).toBe(COMPANY_EMAIL);
  expect(mail.To[0].Address).toBe(email); 

  expect(mail.HTML).not.toContain('DPH');
  await page.setContent(mail.HTML, { waitUntil: 'domcontentloaded' }); 
  await expect(page.getByText('Orientační cena:', { exact: true })).toBeVisible();
  await expect(page.getByText('805.59 Kč', { exact: true })).toBeVisible();
});

test('F-38 Quote email shows a summary of all chosen options (WD-15)', { tag: '@email' }, async ({ page, request }) => { 

  const email = `f38-${Date.now()}@test.local`;

  await page.getByLabel('Jméno *').fill('Test F38'); 
  await page.getByLabel('E-mail *').fill(email);
  await page.getByLabel('Materiál').selectOption('Resin');
  await page.getByLabel('Počet kusů').fill('2');
  await page.getByLabel('Barva').fill('černá');
  await page.getByRole('checkbox', { name: 'Broušení' }).check();
  await page.getByLabel('STL soubor (volitelné)').setInputFiles('test-data/cube_20mm.stl');
  await page.getByRole('button', { name: 'Odeslat poptávku' }).click();
  await expect(page.locator('.alert-success')).toHaveText('Orientační cena: 2785.27 Kč');

  let found = []; 
  await expect.poll(async () => { 
    const search = await request.get(`${MAILPIT}/api/v1/search?query=${encodeURIComponent('to:' + email)}`); 
    found = (await search.json()).messages; // the list of found emails
    return found.length; 
  }, { timeout: 10000 }).toBe(1);
  const mail = await (await request.get(`${MAILPIT}/api/v1/message/${found[0].ID}`)).json();

  for (const internaldata of ['275.88', '62.16', '168.8', '1856.84', '928.42']) { 
    expect(mail.HTML).not.toContain(internaldata); 
  } 

  await page.setContent(mail.HTML, { waitUntil: 'domcontentloaded' }); 
  await expect(page.getByText('2785.27 Kč', { exact: true })).toBeVisible(); 
  await expect(page.getByText('Odhadovaný čas tisku: 1.11 h', { exact: true })).toBeVisible();
  await expect(page.getByText('Shrnutí Vaší poptávky:', { exact: true })).toBeVisible();
  await expect(page.locator('tr', { hasText: 'Soubor:' })).toHaveText(/Soubor:\s*cube_20mm\.stl/); // file row. tr = table row, hasText = find the row that contains this text, then check the whole row's text
  await expect(page.locator('tr', { hasText: 'Materiál:' })).toHaveText(/Materiál:\s*Resin/); // material row
  await expect(page.locator('tr', { hasText: 'Počet kusů:' })).toHaveText(/Počet kusů:\s*2/); // quantity row
  await expect(page.locator('tr', { hasText: 'Barva:' })).toHaveText(/Barva:\s*černá/); // colour row
  await expect(page.locator('tr', { hasText: 'Dodatečné zpracování:' })).toHaveText(/Dodatečné zpracování:\s*Broušení/);
});

test('F-39 Quote email shows only the options that were filled in (WD-15)', { tag: '@email' }, async ({ page, request }) => { 

  const email = `f39-${Date.now()}@test.local`;

  await page.getByLabel('Jméno *').fill('Test F39'); 
  await page.getByLabel('E-mail *').fill(email);
  await page.getByLabel('Materiál').selectOption('PLA');
  await page.getByLabel('STL soubor (volitelné)').setInputFiles('test-data/cube_20mm.stl');
  await page.getByRole('button', { name: 'Odeslat poptávku' }).click();
  await expect(page.locator('.alert-success')).toHaveText('Orientační cena: 759.51 Kč');

  let found = []; 
  await expect.poll(async () => { 
    const search = await request.get(`${MAILPIT}/api/v1/search?query=${encodeURIComponent('to:' + email)}`); 
    found = (await search.json()).messages; // the list of found emails
    return found.length; 
  }, { timeout: 10000 }).toBe(1);
  const mail = await (await request.get(`${MAILPIT}/api/v1/message/${found[0].ID}`)).json();

  for (const internaldata of ['275.88', '62.16', '168.8', '1856.84', '928.42']) { 
    expect(mail.HTML).not.toContain(internaldata); 
  } 

  await page.setContent(mail.HTML, { waitUntil: 'domcontentloaded' }); 
  await expect(page.locator('tr', { hasText: 'Soubor:' })).toHaveText(/Soubor:\s*cube_20mm\.stl/); 
  await expect(page.locator('tr', { hasText: 'Materiál:' })).toHaveText(/Materiál:\s*PLA/);
  await expect(page.locator('tr', { hasText: 'Počet kusů:' })).toHaveText(/Počet kusů:\s*1/);

  await expect(page.locator('tr', { hasText: 'Barva:' })).toHaveCount(0); // no color
  await expect(page.locator('tr', { hasText: 'Dodatečné zpracování:' })).toHaveCount(0); // no post-processing

  await expect(page.locator('tr')).toHaveCount(3); // exactly 3 rows

  expect(mail.HTML).not.toContain('False'); // no technical "False"
  expect(mail.HTML).not.toContain('None'); // no technical "None"
});

test('F-40 Quote email shows the post-processing option correctly (WD-15)', { tag: '@email' }, async ({ page, request }) => { 

  const email = `f40-${Date.now()}@test.local`;

  await page.getByLabel('Jméno *').fill('Test F40'); 
  await page.getByLabel('E-mail *').fill(email);
  await page.getByLabel('Materiál').selectOption('PLA');
  await page.getByRole('checkbox', { name: 'Broušení' }).check();
  await page.getByLabel('STL soubor (volitelné)').setInputFiles('test-data/cube_20mm.stl');
  await page.getByRole('button', { name: 'Odeslat poptávku' }).click();
  await expect(page.locator('.alert-success')).toHaveText('Orientační cena: 1419.51 Kč');

  let found = []; 
  await expect.poll(async () => { 
    const search = await request.get(`${MAILPIT}/api/v1/search?query=${encodeURIComponent('to:' + email)}`); 
    found = (await search.json()).messages; // the list of found emails
    return found.length; 
  }, { timeout: 10000 }).toBe(1);
  const mail = await (await request.get(`${MAILPIT}/api/v1/message/${found[0].ID}`)).json();


  await page.setContent(mail.HTML, { waitUntil: 'domcontentloaded' }); 
  await expect(page.locator('tr', { hasText: 'Dodatečné zpracování:' })).toHaveText(/Dodatečné zpracování:\s*Broušení/); // $/ means "end of the line" because the email's HTML has a space after "Broušení", but Mailpit's HTML has a line break there. The regex ignores that difference.
});

test('F-41 Inquiry email for an STL without material (WD-7, WD-15)', { tag: '@email' }, async ({ page, request }) => { 

  const email = `f41-${Date.now()}@test.local`;

  await page.getByLabel('Jméno *').fill('Test F41'); 
  await page.getByLabel('E-mail *').fill(email);
  await page.getByLabel('STL soubor (volitelné)').setInputFiles('test-data/cube_20mm.stl');
  await page.getByRole('button', { name: 'Odeslat poptávku' }).click();
  await expect(page.getByRole('heading', { name: 'Poptávka přijata', level: 1 })).toBeVisible(); 

  let found = []; 
  await expect.poll(async () => { 
    const search = await request.get(`${MAILPIT}/api/v1/search?query=${encodeURIComponent('to:' + email)}`); 
    found = (await search.json()).messages; // the list of found emails
    return found.length; 
  }, { timeout: 10000 }).toBe(1);
  const mail = await (await request.get(`${MAILPIT}/api/v1/message/${found[0].ID}`)).json();

  expect(mail.Subject).toBe('Potvrzení přijetí poptávky - WellDone3D');
  await page.setContent(mail.HTML, { waitUntil: 'domcontentloaded' }); 
  await expect(page.getByText('Orientační cena')).toHaveCount(0); // no price
  await expect(page.locator('tr', { hasText: 'Soubor:' })).toHaveText(/Soubor:\s*cube_20mm\.stl/); 
  await expect(page.locator('tr', { hasText: 'Počet kusů:' })).toHaveText(/Počet kusů:\s*1/);
  await expect(page.locator('tr', { hasText: 'Materiál:' })).toHaveCount(0);
  await expect(page.getByText('Váš popis:')).toHaveCount(0); // no empty description box (WD-7)
  await expect(page.getByText('Váš STL soubor jsme obdrželi')).toBeVisible();
});

test('F-42 Inquiry email without a file shows the description and options (WD-15)', { tag: '@email' }, async ({ page, request }) => { 

  const email = `f42-${Date.now()}@test.local`;

  await page.getByLabel('Jméno *').fill('Test F42'); 
  await page.getByLabel('E-mail *').fill(email);
  await page.getByLabel('Počet kusů').fill('3');
  await page.getByLabel('Barva').fill('bílá');
  await page.getByLabel('Popis Vašeho záměru').fill('Potřebuji 3 držáky na kolo.\nBarva bílá, do pátku.');
  await page.getByRole('button', { name: 'Odeslat poptávku' }).click();
  await expect(page.getByRole('heading', { name: 'Poptávka přijata', level: 1 })).toBeVisible(); 

  let found = []; 
  await expect.poll(async () => { 
    const search = await request.get(`${MAILPIT}/api/v1/search?query=${encodeURIComponent('to:' + email)}`); 
    found = (await search.json()).messages; // the list of found emails
    return found.length; 
  }, { timeout: 10000 }).toBe(1);
  const mail = await (await request.get(`${MAILPIT}/api/v1/message/${found[0].ID}`)).json();

  await page.setContent(mail.HTML, { waitUntil: 'domcontentloaded' });

  const description = await page.getByText('Potřebuji 3 držáky na kolo.').innerText(); // innerText = the desc inside the description box, as the reader sees it. It should still have the line break (\n) that was typed in the form.
  expect(description).toContain('\n');

  await expect(page.locator('tr', { hasText: 'Počet kusů:' })).toHaveText(/Počet kusů:\s*3/); // quantity row
  await expect(page.locator('tr', { hasText: 'Barva:' })).toHaveText(/Barva:\s*bílá/); // colour row
  await expect(page.locator('tr', { hasText: 'Soubor:' })).toHaveCount(0); // no file row
  await expect(page.locator('tr', { hasText: 'Materiál:' })).toHaveCount(0); // no material row
  await expect(page.getByText('Jelikož jste nepřiložili STL soubor')).toBeVisible();
});

test('F-43 Czech characters in the email summary (WD-15)', { tag: '@email' }, async ({ page, request }) => { 

  const email = `f43-${Date.now()}@test.local`;

  await page.getByLabel('Jméno *').fill('Žofie Řeháková'); 
  await page.getByLabel('E-mail *').fill(email);
  await page.getByLabel('Materiál').selectOption('PETG');
  await page.getByLabel('Barva').fill('žlutá');
  await page.getByRole('checkbox', { name: 'Broušení' }).check();
  await page.getByLabel('STL soubor (volitelné)').setInputFiles({ name: 'křeslo.stl', mimeType: 'application/octet-stream', buffer: fs.readFileSync('test-data/cube_20mm.stl') });
  await page.getByRole('button', { name: 'Odeslat poptávku' }).click();
  await expect(page.locator('.alert-success')).toHaveText('Orientační cena: 1419.59 Kč');

  let found = []; 
  await expect.poll(async () => { 
    const search = await request.get(`${MAILPIT}/api/v1/search?query=${encodeURIComponent('to:' + email)}`); 
    found = (await search.json()).messages; // the list of found emails
    return found.length; 
  }, { timeout: 10000 }).toBe(1);
  const mail = await (await request.get(`${MAILPIT}/api/v1/message/${found[0].ID}`)).json();

  await page.setContent(mail.HTML, { waitUntil: 'domcontentloaded' });
  await expect(page.getByText('Dobrý den Žofie Řeháková,', { exact: true })).toBeVisible();
  await expect(page.locator('tr', { hasText: 'Soubor:' })).toHaveText(/Soubor:\s*křeslo\.stl/); 
  await expect(page.locator('tr', { hasText: 'Materiál:' })).toHaveText(/Materiál:\s*PETG/);
  await expect(page.locator('tr', { hasText: 'Barva:' })).toHaveText(/Barva:\s*žlutá/);
  await expect(page.locator('tr', { hasText: 'Dodatečné zpracování:' })).toHaveText(/Dodatečné zpracování:\s*Broušení/);
});

test('F-44 HTML in the colour field is shown as plain text in the email', { tag: '@email' }, async ({ page, request }) => { 

  const email = `f44-${Date.now()}@test.local`;
  const attack = '<b>test</b><script>alert(1)</script>'; // HTML + script typed as a colour

  await page.getByLabel('Jméno *').fill('Test F44'); 
  await page.getByLabel('E-mail *').fill(email);
  await page.getByLabel('Materiál').selectOption('PLA');
  await page.getByLabel('Barva').fill(attack);
  await page.getByLabel('STL soubor (volitelné)').setInputFiles('test-data/cube_20mm.stl');
  await page.getByRole('button', { name: 'Odeslat poptávku' }).click();
  await expect(page.locator('.alert-success')).toHaveText('Orientační cena: 759.51 Kč');

  let found = []; 
  await expect.poll(async () => { 
    const search = await request.get(`${MAILPIT}/api/v1/search?query=${encodeURIComponent('to:' + email)}`); 
    found = (await search.json()).messages; // the list of found emails
    return found.length; 
  }, { timeout: 10000 }).toBe(1);
  const mail = await (await request.get(`${MAILPIT}/api/v1/message/${found[0].ID}`)).json();

  expect(mail.HTML).toContain('&lt;b&gt;test&lt;/b&gt;'); // in the source, < and > were turned into safe characters
  expect(mail.HTML).not.toContain('<script>alert(1)</script>'); // the real script tag is not in the email

  let popupAppeared = false; // remembers whether a pop-up appeared
  page.on('dialog', async dialog => { // runs if any pop-up (alert) appears
    popupAppeared = true; // note it
    await dialog.dismiss(); // close it, so the test can continue
  }); // end of the listener

  await page.setContent(mail.HTML, { waitUntil: 'domcontentloaded' }); // show the email
  expect(popupAppeared).toBe(false); // no pop-up appeared
  await expect(page.locator('tr', { hasText: 'Barva:' })).toHaveText(`Barva: ${attack}`); // the colour is shown as plain text
  await expect(page.locator('tr', { hasText: 'Barva:' }).locator('b')).toHaveCount(0); // no real bold element was created
  // locator('b') finds any <b> element inside the row. It should not exist, because the <b> was turned into safe text. b is the HTML tag for bold text, and it is used in the attack string to see if the email shows it as real bold text or just as plain text.
});


/* ==========================================================================
   HOW THE SAME EMAIL CHECK WOULD LOOK WITH THE GMAIL API
   --------------------------------------------------------------------------
   Same logic as Mailpit: search -> open by ID -> read fields -> check.
   Differences: login token in every request, other field names,
   subject hidden in a list of headers, HTML body encoded in base64.
   Not used in this project: Gmail needs OAuth set-up, and test emails
   should never go to real mailboxes. Mailpit is the standard test tool.
   ==========================================================================

const GMAIL = 'https://gmail.googleapis.com/gmail/v1/users/me'; // Gmail API address
const TOKEN = process.env.GMAIL_TOKEN; // access token kept outside the code

let found = []; // emails found by Gmail
await expect.poll(async () => { // ask Gmail until the email is there
  const search = await request.get(`${GMAIL}/messages?q=${encodeURIComponent('to:' + email)}`, { // parameter "q", not "query"
    headers: { Authorization: `Bearer ${TOKEN}` }, // proof that we may read this mailbox
  });
  found = (await search.json()).messages || []; // empty list if nothing is found
  return found.length;
}, { timeout: 60000 }).toBe(1); // real email is slower

const response = await request.get(`${GMAIL}/messages/${found[0].id}?format=full`, { // "id" in lower case
  headers: { Authorization: `Bearer ${TOKEN}` }, // the token again
});
const mail = await response.json(); // Gmail's structure

const subject = mail.payload.headers.find(header => header.name === 'Subject').value; // subject from the headers list
const htmlPart = mail.payload.parts.find(part => part.mimeType === 'text/html'); // the HTML part
const html = Buffer.from(htmlPart.body.data, 'base64url').toString('utf8'); // decode the body

expect(subject).toBe('Vaše kalkulace 3D tisku je připravena');
await page.setContent(html);

   ========================================================================== */