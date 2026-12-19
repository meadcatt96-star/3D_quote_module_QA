# WellDone3D – 3D Print Quote Module: Manual & Automated Testing

End-to-end testing of a custom Odoo 17 module (`weldone_3d`) that gives customers an instant price
for 3D model from an uploaded STL file. The project covers the full QA cycle: test design, three test
runs across three builds, bug reporting in Jira, implementing and verifying fixes, and an automated
Playwright suite running in three desktop browsers and on two mobile devices.

![Quote form (Build 3)](screenshots/Quote_form_after_WD-15.png)

---

## My role

WellDone3D is a small family start-up. The founder came to me with the idea of an price calculator for 3D printing and explained what it should do. He delegated the rest to me as a real
project, from specification to a tested module.

**What I did:**
- **Specification:** wrote a document describing how the module should work: the customer flow,
  the rules (STL quote vs. manual inquiry), the pricing formula, the form fields and the customer-facing texts. The later improvement WD-15 is written as a user story with acceptance criteria in Jira
- **Business logic:** defined the pricing formula (material, machine time, labour, post-processing,
  preparation fee, failure buffer, markup) and the different rules for FDM and resin printing
- **Implementation:** the module was implemented with the help of 1 sotware developer among the staff and AI coding assistant, based on my specification; I reviewed it, set up the test environment and deployed it
- **Testing:** test design, three test runs on three builds, 15 Jira issues
- **Fixes and improvement:** implemented and verified the fixes for WD-2 to WD-14, and proposed and
  specified the improvement WD-15 (order summary in emails)
- **During testing:** clarified missing business rules with the founder (VAT, estimate vs. official offer, who is allowed to see costs) and recorded them as clarified requirements. 
===

## Highlights

- **3 builds, 3 test runs:** Build 1 rejected (installation blocker), Build 2 accepted with 14 issues,
  Build 3: all fixes verified, **0 regressions**
- **54 manual test cases:** 45 functional + 9 non-functional (ISO 25010: performance, compatibility, usability, security)
- **15 Jira issues:** 14 bugs (1 blocker, 1 critical) + 1 improvement
- **Fixes implemented and verified** in a local test environment (Build 3)
- **[N] automated Playwright tests:** UI, validation and boundaries, price calculation, email content via the
  Mailpit API, security (XSS, CSRF, access control, rate limiting), accessibility (axe-core WCAG scan), mobile layout and performance
- **Cross-browser:** Chromium, Firefox, WebKit + Pixel 7 and iPhone 13 (mobile layout)

---

## The module under test

A public page `/3d-quote` where a customer can:

- upload an **STL file**, choose a material, quantity, colour and post-processing -> gets an **instant
  price estimate**; Odoo creates a quotation and sends a confirmation email
- or send a **request without a file** -> Odoo creates a CRM lead and sends a confirmation email

Staff review every request in the backend, adjust the quotation if needed, and send the official offer manually.

**Clarified requirements** (agreed with the business during testing):
- the automatic price is a **non-binding estimate without VAT**; the official offer (with VAT) is sent by staff
- all staff may see the internal cost breakdown (small business)
- a "not watertight" model warning is for staff review only and doesn't block the estimate

---

## Tech stack

| Area | Tools |
|---|---|
| Application | Odoo 17, PostgreSQL 15, Python (module code) |
| Test environment | Docker Compose (Odoo + PostgreSQL + Mailpit), local on macOS |
| Email testing | Mailpit (catches all outgoing emails; REST API) |
| Manual testing | Google Sheets (test cases and runs), Jira (bug tracking), Chrome DevTools, Lighthouse |
| Automation | Playwright (JavaScript), `@axe-core/playwright` |
| Other | VS Code, Git/GitHub, `xmllint` |

---

## Test documentation

- **Test cases and test runs (Google Sheets):** [3D Print Quotes Module Testing]([https://docs.google.com/spreadsheets/d/1q8mxm-jwlERo1UDWZH2AY2b9pZxGNdC4xXrSVlt1PFQ/edit?usp=sharing])
- **PDF export of the test runs:** [/manual-qa-docs](manual_qa_docs/3D Print Quotes Module Testing (2).pdf)
- **Bug reports (WD-1 to WD-15):** [PDF reports](/bug-reports) · [Jira export (CSV)](bug_reports/Jira_WD1.csv)
- **Screenshots:** [screenshots](/screenshots)

> Bugs were tracked in Jira (project key WD). Jira's free plan doesn't allow public access,
> so the issues are exported here as PDF and CSV.

![Jira board](screenshots/jira_board.png)

---

## Test approach

- **Scope:** customer side (form, price page, emails) and staff side (quote requests, quotations,
  CRM leads, configuration)
- **Test design techniques:** equivalence partitioning, boundary value analysis (file size 100 MB / 100 MB + 1 B, quantity 0 / −5 / 2.5), negative testing, error guessing, risk-based prioritisation
- **Test types:** positive, negative, boundary, edge, security, usability/accessibility, performance, compatibility
- **Risk rating:** risk = impact × likelihood. **High** = price, customer data/security, main flow;
  **Medium** = customer experience or staff workload, recoverable; **Low** = cosmetic or rare
- **Bypassing client-side checks:** browser validation (`required`, `type="email"`, `min`, `accept`) was
  removed in DevTools to verify that the **server** validates the input as well
- **Expected prices** were calculated independently from the business's pricing formula before testing (test oracle)

---

## Test runs

| Run | Build | Date | Result |
|---|---|---|---|
| Run 1 | Build 1 (17.0.1.0.0, as delivered) | 2026-12-07 | **REJECTED:** installation fails (WD-1, Blocker); all other tests blocked |
| Run 2 | Build 2 (17.0.1.0.1, hotfix WD-1) | 2026-12-08 / 12-10 | **ACCEPTED:** functional 29 passed / 9 failed; non-functional 7 passed / 2 failed |
| Run 3 | Build 3 (17.0.1.0.2, fixes WD-2 to WD-14 + WD-15) | 2026-12-14 | **ACCEPTED:** all retests passed, **0 regressions**; 7 new tests for WD-15 passed |

Each run records the build, environment, smoke test, results and release decision.
Run 3 marks every test as **Retest**, **Regression** or **New**, with the Run 2 status shown side by side.

---

## Bugs found

| ID | Summary | Severity | Status |
|---|---|---|---|
| WD-1 | Module installation fails (ParseError in the form view) | Blocker | Fixed (Build 2) |
| WD-2 | Server accepts an invalid email address when browser validation is bypassed | Medium | Fixed |
| WD-3 | Invalid STL file (text, not a 3D model) gets an automatic price instead of being rejected | High | Fixed |
| WD-4 | Request Type shows “STL Auto Quote” for a request handled as a manual inquiry (STL uploaded without material) | Minor | Fixed |
| WD-5 | The module does not convert 2.5 in Quantity to a whole number | Minor | Fixed |
| WD-6 | Automatic email delivery fails | Highest | Fixed |
| WD-7 | The customer receives incorrect information in an automatic email if they submit an STL file without a material | Minor | Fixed |
| WD-8 | Quote requests do not have a readable name or correct reference number | Minor | Fixed |
| WD-9 | Incorrect taxation in generated emails | High | Fixed |
| WD-10 | Success page shows fake price data | Minor | Fixed |
| WD-11 | Quote form fields are not associated with their labels | Minor | Fixed |
| WD-12 | Heading levels on the quote page skip from h1 to h5 | Low | Fixed (configuration) |
| WD-13 | The quote form doesn’t display its limits | Minor | Fixed |
| WD-14 | The module does not have spam protection | High | Partially fixed | In review |
| WD-15 | *Improvement:* Confirmation emails show a summary of the customer’s submitted options | – | Done |

**Example: email before and after the fixes**

| Build 2: email never delivered, `${…}` in From/To | Build 3: email in Mailpit with order summary |
|---|---|
| ![Before](screenshots/Email_dalivery_failed.png) | ![After](screenshots/mailpit_after_WD-15.png) |

---

## Fixes implemented (Build 3)

| Bug | Fix | File |
|---|---|---|
| WD-2 | Server-side email validation (`email_normalize`) | `controllers/main.py` |
| WD-3 | Model with zero volume raises an error - "calculation failed" route | `models/quote_request.py` |
| WD-4 | Request Type depends on file and material | `models/quote_request.py` |
| WD-5 | Quantity must be a whole number ≥ 1, otherwise an error message | `controllers/main.py` |
| WD-6 | Email placeholders changed to Odoo 17 syntax `{{ … }}` | `data/mail_templates.xml` |
| WD-7 | Email text depends on whether a file was attached; empty description hidden | `data/mail_templates.xml` |
| WD-8 | `_rec_name = 'partner_name'` | `models/quote_request.py` |
| WD-9 | VAT statement removed from the automatic email (business decision) | `data/mail_templates.xml` |
| WD-10 | Price kept in the server session instead of the URL | `controllers/main.py` |
| WD-11 | `for`/`id` pairs on all labels and fields | `views/website_form.xml` |
| WD-12 | Footer headings changed to h2 in the website editor | configuration |
| WD-13 | Hints: "Max. 100 MB, formát .stl", "Pro automatický výpočet ceny vyberte materiál" | `views/website_form.xml` |
| WD-14 | Honeypot field + max 5 submissions per hour per session | `controllers/main.py`, `views/website_form.xml` |
| WD-15 | Order summary table in both email templates | `data/mail_templates.xml` |

Each fix was verified in Run 3 with evidence attached to its respected Jira bug


---

## Automated tests (Playwright)

The automated suite covers the **customer side**. Backend screens (quotations, CRM, configuration)
are covered by the manual tests: Odoo's backend UI uses generated element IDs and complex widgets,
so automating it would be slow and fragile, and it adds little to the manual coverage.

| File | Tests | What is covered |
|---|---|---|
| `quote-form.spec.js` | F-01 | Form fields, labels, default values, material list, hints |
| `pricing.spec.js` | F-02, F-03, F-06 to F-10 | Inquiry and price pages; price calculation (data-driven) |
| `validation.spec.js` | F-12 to F-18, F-20 to F-24 | Required fields, invalid email, file type, broken STL, file size and quantity boundaries; browser checks bypassed |
| `emails.spec.js` | F-26, F-31, F-32, F-34, F-38 to F-44 | Email content via the Mailpit API: subject, sender, recipient, summary, no internal costs, HTML escaping |
| `security.spec.js` | F-36, F-37, NF-06 to NF-09 | Fake price page, XSS, records not public, CSRF, rate limit, honeypot, SQL injection |
| `nonfunctional.spec.js` | NF-01 to NF-04 | Load and response time, mobile layout, label focus, keyboard-only use, **axe-core WCAG scan** |

**Techniques used:** data-driven tests, `getByRole`/`getByLabel` locators (stable, accessibility-based),
API calls with Playwright's `request` fixture, `expect.poll` for asynchronous results, in-memory test files, pop-up (dialog) listeners for XSS, a second browser context as a positive control, tags and project filters.

![Playwright report](screenshots/playwright_report.png)

### Run the tests

Prerequisites: 

```bash
npm install
npx playwright install                       # browsers
python3 make_stl_files.py                    # creates the test files, incl. the 100 MB files (not in Git)
npx playwright test                          # all tests, all browsers
npx playwright test --project=chromium       # one browser
npx playwright test --grep @security         # by tag: @smoke, @email, @security, @boundary, @accessibility, @performance, @mobile
npx playwright show-report                   # HTML report
```

---

## Test environment

```bash
cd odoo-env
docker compose up -d        # Odoo (localhost:8069), PostgreSQL, Mailpit (localhost:8025)
```

Set-up for every test run (fresh database `weldone_test`, no demo data):
1. Install the module: Apps -> Update Apps List -> activate WellDone3D Print Quotes
2. Company currency CZK, company email set
3. Outgoing mail server: SMTP `mailpit`, port `1025`
4. Post-processing option Broušení (200 Kč, 0.5 h)
5. Website footer headings set to Heading 2 (WD-12)

The email templates are loaded only on a fresh install (`noupdate="1"`), so every build is tested on a new database.

---

## Challenges and lessons learned

**Installation blocker (Build 1).** The first installation attempt failed due to the build incompartibility with Odoo, so the whole run was blocked. I documented it as one Blocker, marked all other tests Blocked with the bug ID, and rejected the build.

**"No email" was a template problem.** No emails arrived, and at first it looked like a missing mail server. Opening the failed emails in Odoo (Settings -> Technical -> Emails) showed the literal text `${object.email}` as the recipient: the templates used syntax from older Odoo versions. One root cause, one bug (WD-6), linked to every affected test.

**A library that doesn't raise an issue.** I expected a text file named `.stl` to cause an error. Instead, the STL library read it as an empty model and the module priced it (WD-3). Lesson: test what the system actually does with invalid input.

**Clarifying requirements is part of testing.** Several findings depended on business rules that weren't
written down (VAT, estimate vs. offer, who may see costs). I noted each clarified requirement in the
test documentation, so expected results are traceable to a decision.

**Fixes need their own checks.** A broken XML tag in the email template would have stopped the
installation; `xmllint` found it in one second. Templates with `noupdate="1"` aren't reloaded on
upgrade, so each build had to be tested on a fresh database.

**Stable locators.** Odoo generates IDs such as `email_to_0` that change between screens. After the
WD-11 fix, every field has a label, hence, auto tests use `getByLabel`/`getByRole`. The tests now double as an accessibility regression check: if a label is disconnected again, they'll fail.

**Operating-system and tool details:**
- macOS stores accented file names (`křeslo.stl`) in a different Unicode form, so comparisons failed.
  The tests upload the file content under a name defined in the code instead.
- Playwright can't create in-memory files over 50 MB, so the 100 MB boundary tests use real files
  (generated by a script and excluded from Git).

**Cross-browser debugging.** Running Firefox and WebKit showed three different kinds of problems:
- **A test-tool difference:** Firefox never fired the "load" event when email HTML replaced an Odoo page, so `setContent` now waits for `domcontentloaded`, whereas Chrome and Webkit behave normally the default "load" wait.

- **A configuration mistake:** the new desktop projects were missing the `@mobile` filter.

- **An intermittent failure:** in Firefox, some submissions occasionally did nothing. My first assumption
  (server load from 100 MB uploads) wasn't correct: the Playwright trace showed the form was
  filled and clicked, but no request was sent. The cause was Odoo blocking clicks until its lazily
  loaded website scripts are ready. I would blame it on Playwright's automation super speed. Fix: wait for `networkidle` after opening the page. The 100 MB boundary tests run in Chromium only, because the limit is checked on the server.
- WebKit (Safari) skips buttons and checkboxes with Tab due to default on macOS, so the keyboard-only test is skipped.

**Security check.** The rate limit (5 submissions per hour) also applied to my test sessions.
Each automated test runs in a fresh browser, so only the rate-limit test reaches it.
To prove the honeypot discards bot submissions, "no email arrived" isn't enough (maybe email was
broken), so the test sends a normal submission afterwards as a positive control.

**Sharing the work.** Jira's free plan can't be made public, so the issues are exported (PDF + CSV), and
the test runs are shared as a live Google Sheet, because a PDF of a wide sheet isn't readable.

---

## Known limitations and next steps

- **WD-14 follow-up:** the per-session rate limit can be bypassed by a bot that starts a new session
  each time. Planned before go-live: a captcha (e.g. Cloudflare Turnstile) and rate limiting in the web server
- **CI:** the suite runs locally against Docker. Running it in GitHub Actions needs Odoo, PostgreSQL and
  Mailpit as services, with the module installed
- **API testing:** planned as a separate Postman project (Odoo JSON-RPC and the Mailpit API)
- **Not covered:** several post-processing options in one request (only one option exists);
  OS file-picker behaviour; real-network performance (all timings measured locally)


---

## Repository structure

```
weldone3d-qa/
├── bug_reports/              # WD-1 to WD-15 (PDF) + jira.csv
├── manual_qa_docs/           # test runs: Run 1–3 (PDF export of the Google Sheet)
├── odoo-env/                 # Docker test environment (Odoo, PostgreSQL, Mailpit) + the weldone_3d module
├── screenshots/              # Jira board, emails, quote form, Playwright report
├── test-data/                # STL and other test files (100 MB files are generated, not in Git)
├── tests/                    # Playwright tests (*.spec.js)
├── .gitignore
├── make_stl_files.py         # generates the test files
├── package.json              # Node.js dependencies (Playwright, axe-core)
├── playwright.config.js      # Playwright settings: base URL, browsers, mobile devices
└── README.md
```

