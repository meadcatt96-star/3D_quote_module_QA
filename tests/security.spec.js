import { test, expect } from '@playwright/test';

const MAILPIT = 'http://localhost:8025'; // address of Mailpit and its API

test('F-36 Fake price page: a price in the URL is ignored (WD-10)', { tag: '@security' }, async ({ page }) => {

    // why put let popupAppeared before page.goto()? Because the page.goto() line opens a page, and that page might run a script from the URL, which could open a pop-up. 
    // If that happens, the test fails, so we need to know whether a pop-up appeared. 
    // But if we put let popupAppeared after page.goto(), then the pop-up might appear before we even create the variable, and then we wouldn't know about it. 
    // So we create the variable first, then open the page.

  let popupAppeared = false; // remembers whether a pop-up appeared. Why false? Because the page should never run any script from the URL, so no pop-up should appear.
  page.on('dialog', async dialog => { // runs if any pop-up (alert) appears
    popupAppeared = true; // note it. Why true? Because a pop-up should never appear, so if it does, the test fails.
    await dialog.dismiss(); // close it, so the test can continue
  }); // end of the listener

  await page.goto('/quote-success?total=1'); 
  await expect(page.getByRole('heading', { name: 'Cenová nabídka', level: 1 })).toBeVisible(); 
  await expect(page.getByText('Pro získání orientační ceny vyplňte prosím formulář.')).toBeVisible(); 

  await expect(page.locator('.alert-success')).toHaveCount(0); // no price box
  await expect(page.getByText('Podrobnosti jsme Vám zaslali e-mailem')).toHaveCount(0); // no false "email sent" claim

  await page.goto(`/quote-success?total=${encodeURIComponent('<b>99</b>')}`); // HTML inside the URL (encodeURIComponent makes it URL-safe)
  await expect(page.locator('.alert-success')).toHaveCount(0); // still no price box
  await expect(page.locator('#wrap').getByText('99')).toHaveCount(0); // the 99 from the URL isn't displayed at all

  await page.goto(`/quote-success?total=${encodeURIComponent('<script>alert(1)</script>')}`); // a script inside the URL
  await expect(page.getByRole('heading', { name: 'Cenová nabídka', level: 1 })).toBeVisible();
  expect(popupAppeared).toBe(false); // no script ran on any of the three pages
});

test('F-37 Script in the name and description does not run (XSS)', { tag: '@security' }, async ({ page, request }) => {

    // why put let popupAppeared before page.goto()? Because the page.goto() line opens a page, and that page might run a script from the URL, which could open a pop-up. 
    // If that happens, the test fails, so we need to know whether a pop-up appeared. 
    // But if we put let popupAppeared after page.goto(), then the pop-up might appear before we even create the variable, and then we wouldn't know about it. 
    // So we create the variable first, then open the page.

  let popupAppeared = false; // remembers whether a pop-up appeared. Why false? Because the page should never run any script from the URL, so no pop-up should appear.
  page.on('dialog', async dialog => { // runs if any pop-up (alert) appears
    popupAppeared = true; // note it. Why true? Because a pop-up should never appear, so if it does, the test fails.
    await dialog.dismiss(); // close it, so the test can continue
  }); // end of the listener

  const email = `f37-${Date.now()}@test.local`;

  await page.goto('/3d-quote');
  await page.waitForLoadState('networkidle'); // wait until Odoo's late scripts are ready
  await page.getByLabel('Jméno *').fill('<script>alert(1)</script>'); // a script as the name
  await page.getByLabel('E-mail *').fill(email);
  await page.getByLabel('Popis Vašeho záměru').fill('<img src=x onerror=alert(2)>'); // a second attack in the description
  await page.getByRole('button', { name: 'Odeslat poptávku' }).click();
  await expect(page.getByRole('heading', { name: 'Poptávka přijata', level: 1 })).toBeVisible(); 

  let found = []; 
  await expect.poll(async () => { 
      const search = await request.get(`${MAILPIT}/api/v1/search?query=${encodeURIComponent('to:' + email)}`); 
      found = (await search.json()).messages; // the list of found emails
      return found.length; 
    }, { timeout: 10000 }).toBe(1);
  const mail = await (await request.get(`${MAILPIT}/api/v1/message/${found[0].ID}`)).json();

  await page.setContent(mail.HTML, { waitUntil: 'domcontentloaded' }); // display the email in the browser, so we can check whether any script runs
  expect(popupAppeared).toBe(false);
  await expect(page.getByText('Dobrý den <script>alert(1)</script>,', { exact: true })).toBeVisible();
  await expect(page.getByText('Váš popis:', { exact: true })).toBeVisible(); 
  await expect(page.locator('img[src="x"]')).toHaveCount(0); // no real image element
});

test('NF-06 Staff records are not visible to the public', { tag: '@security' }, async ({ page }) => { 

  const addresses = [
    '/web#model=weldone.quote.request&view_type=list', // list of quote requests
    '/web#model=crm.lead&view_type=list', // list of CRM leads
    '/web#id=1&model=weldone.quote.request&view_type=form', // a direct link to one request
  ];

  for (const address of addresses) { // try every address
    await page.goto(address); 
    await expect(page).toHaveURL(/\/web\/login/); // redirected to the login page
    await expect(page.locator('#login')).toBeVisible(); // the login field is shown
    await expect(page.getByText('Quote Requests')).toHaveCount(0); // no staff menu or data visible
  }
});

test('NF-07 Form submission without a valid CSRF token is rejected', { tag: '@security' }, async ({ request }) => {

  const noToken = await request.post('/3d-quote/submit', { // send the form directly to the server, like another website would
    form: { name: 'Test NF07a', email: `nf07a-${Date.now()}@test.local` }, // form data WITHOUT csrf_token
  });
  expect(noToken.status()).toBe(400);

  const fakeToken = await request.post('/3d-quote/submit', {
    form: { csrf_token: 'fake-token-123', name: 'Test NF07b', email: `nf07b-${Date.now()}@test.local` }, 
  });
  expect(fakeToken.status()).toBe(400); 
});

test('NF-08 Rate limit: the 6th submission within an hour is rejected (WD-14)', { tag: '@security' }, async ({ page }) => {

  for (const number of [1, 2, 3, 4, 5]) { // five allowed submissions from the same browser

    await page.goto('/3d-quote');
    await page.waitForLoadState('networkidle'); // wait until Odoo's late scripts are ready
    await page.getByLabel('Jméno *').fill(`Spam ${number}`);
    await page.getByLabel('E-mail *').fill(`nf08-${number}-${Date.now()}@test.local`);
    await page.getByLabel('Popis Vašeho záměru').fill('test');
    await page.getByRole('button', { name: 'Odeslat poptávku' }).click();
    await expect(page.getByRole('heading', { name: 'Poptávka přijata', level: 1 })).toBeVisible(); 
  }

  await page.goto('/3d-quote'); // the 6th attempt
  await page.waitForLoadState('networkidle'); // wait until Odoo's late scripts are ready
  await page.getByLabel('Jméno *').fill('Spam 6'); 
  await page.getByLabel('E-mail *').fill(`nf08-6-${Date.now()}@test.local`); 
  await page.getByLabel('Popis Vašeho záměru').fill('test'); 
  await page.getByRole('button', { name: 'Odeslat poptávku' }).click(); 
  await expect(page).toHaveURL(/error=too_many/); 
  await expect(page.locator('.alert-danger')).toHaveText('Odeslali jste příliš mnoho poptávek. Zkuste to prosím později nebo nám napište e-mail.');
});

test('NF-08 Honeypot: a submission with the hidden field filled out is discarded (WD-14)', { tag: '@security' }, async ({ page, request, browser }) => { 
  // The bot fills the hidden field and submits.
  // A normal visitor, in a separate session, submits normally.
  // The check: the normal visitor's email is there, so the system works; the bot's email isn't, so the bot was discarded.

  const botEmail = `nf08b-${Date.now()}@test.local`; // the bot's email address

  await page.goto('/3d-quote'); // open the form
  await page.waitForLoadState('networkidle'); // wait until Odoo's late scripts are ready
  await page.getByLabel('Jméno *').fill('Bot'); // name
  await page.getByLabel('E-mail *').fill(botEmail); // the bot's email
  await page.locator('#hp_check').evaluate(field => { field.value = 'I am a bot'; }); // fill the hidden field, as a bot would
  await page.getByRole('button', { name: 'Odeslat poptávku' }).click(); // submit
  await expect(page).toHaveURL(/inquiry=1/); // the bot sees a normal "success" page

  const controlEmail = `nf08c-${Date.now()}@test.local`; // a normal visitor's email
  const controlContext = await browser.newContext(); // a fresh browser session, so the rate limit and cookies start from zero
  const controlPage = await controlContext.newPage(); // a new tab in that session

  await controlPage.goto('/3d-quote'); // open the form as a normal visitor
  await controlPage.waitForLoadState('networkidle'); // wait until the page is ready
  await controlPage.getByLabel('Jméno *').fill('Control visitor'); // name
  await controlPage.getByLabel('E-mail *').fill(controlEmail); // email
  await controlPage.getByRole('button', { name: 'Odeslat poptávku' }).click(); // submit normally (hidden field left empty)
  await expect(controlPage).toHaveURL(/inquiry=1/); // accepted
  
  // check
  await expect.poll(async () => { // wait until the normal visitor's email has arrived
    const search = await request.get(`${MAILPIT}/api/v1/search?query=${encodeURIComponent('to:' + controlEmail)}`); // API: search for it
    return (await search.json()).messages.length; // how many found
  }, { timeout: 10000 }).toBe(1); // it arrived, so emails are being processed and delivered

  const botSearch = await request.get(`${MAILPIT}/api/v1/search?query=${encodeURIComponent('to:' + botEmail)}`); // now search for the bot's email
  expect((await botSearch.json()).messages.length).toBe(0); // still nothing, so the bot's submission was discarded
  await controlContext.close(); // close the extra session
}); 

test('NF-09 SQL injection text is stored as plain text and the database keeps working', { tag: '@security' }, async ({ page }) => {

  await page.goto('/3d-quote');
  await page.waitForLoadState('networkidle'); // wait until Odoo's late scripts are ready
  await page.getByLabel('Jméno *').fill("' OR 1=1 --"); // SQL injection in the name (double quotes outside, because the text contains ')
  await page.getByLabel('E-mail *').fill(`nf09-${Date.now()}@test.local`); 
  await page.getByLabel('Popis Vašeho záměru').fill("'; DROP TABLE crm_lead; --"); // SQL command trying to delete the leads table
  await page.getByRole('button', { name: 'Odeslat poptávku' }).click();
  await expect(page.getByRole('heading', { name: 'Poptávka přijata', level: 1 })).toBeVisible();  // treated as an ordinary inquiry

  await page.goto('/3d-quote'); // control check: is the database still fine?
  await page.waitForLoadState('networkidle'); // wait until Odoo's late scripts are ready
  await page.getByLabel('Jméno *').fill('Test NF09 control'); 
  await page.getByLabel('E-mail *').fill(`nf09b-${Date.now()}@test.local`);
  await page.getByLabel('Popis Vašeho záměru').fill('Standard inquiry to check the database is still working.');
  await page.getByRole('button', { name: 'Odeslat poptávku' }).click(); 
  await expect(page.getByRole('heading', { name: 'Poptávka přijata', level: 1 })).toBeVisible(); // works.
});