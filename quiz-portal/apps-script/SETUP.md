# PBRSBT Quiz — Private Google Sheets collection setup

The quiz portal sends each completed application to a private Google Spreadsheet. The spreadsheet is created in the Google account that runs `setup()`; it is not made public.

## 1. Create the private spreadsheet

1. Sign in to the Google account where the Trust should keep the applicant records.
2. Open https://script.google.com/ and choose **New project**.
3. Open the repository file `quiz-portal/apps-script/Code.gs` and copy its complete contents into the Apps Script editor, replacing the starter code.
4. Save the project.
5. Select the function **setup** and click **Run**. Approve the requested Google permissions.
6. Open **Execution log**. Copy the spreadsheet URL shown there. The spreadsheet contains:
   - **আবেদন তালিকা** — applicant details and UTRs
   - **Admin Dashboard** — total applications and payment verification counts

Keep this spreadsheet private. Share it only with authorized Trust administrators.

## 2. Deploy the receiving endpoint

1. In Apps Script, click **Deploy → New deployment**.
2. Select type **Web app**.
3. Set **Execute as: Me**.
4. Set **Who has access: Anyone** (the public quiz page needs to submit applications without asking every participant to sign in).
5. Click **Deploy**, authorize if asked, and copy the Web app URL ending in `/exec`.

The web app accepts new application submissions only. It does not expose a read/list endpoint for the spreadsheet.

## 3. Connect the website

In `quiz-portal/index.html`, find:

```js
const SUBMISSION_ENDPOINT="";
```

Paste the Web app URL between the quotation marks, for example:

```js
const SUBMISSION_ENDPOINT="https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec";
```

Commit the change to the `main` branch. After GitHub Pages finishes deploying, test one application and check that a new row appears in **আবেদন তালিকা**.

## 4. Verify payments

New rows are marked **অপেক্ষমাণ** in the **পেমেন্ট যাচাই** column. After checking the UTR in the Trust's UPI/bank account, an authorized administrator can change it to **যাচাই হয়েছে**. The Admin Dashboard counts update from the sheet.

## Important privacy and reliability notes

- The spreadsheet remains private to its owner and people explicitly shared with.
- The web app is publicly callable so applicants can submit. Do not put spreadsheet IDs, passwords, or private credentials in the website.
- This verifies receipt of an application, **not** receipt of money. UTR/payment verification must be done by an administrator.
- Test with a sample application before announcing the portal. Do not use real applicant information until the endpoint is deployed and tested.
- If you change the Apps Script code after deployment, create a new deployment version or edit the existing deployment to use the latest version.
