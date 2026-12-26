# PBRSBT Quiz Management — Deployment Checklist

GitHub Pages changes do not automatically deploy Google Apps Script or Cloudflare Worker. Complete these steps before expecting live Quiz data in Admin.

## 1) Update Quiz submission Apps Script
1. Open the existing Quiz Portal Apps Script project.
2. Copy the complete updated source from quiz-portal/apps-script/Code.gs in GitHub into its Code.gs file and Save.
3. Do NOT run setup() again; keep the existing Quiz spreadsheet.
4. Deploy → Manage deployments → Edit (pencil) → Version: New version → Deploy.
5. Keep the existing /exec URL; it is already configured in the Portal.
After this update, applicants may submit without UTR (status: পেমেন্ট বাকি) or with UTR (status: অপেক্ষমাণ).

## 2) Get the Quiz Spreadsheet ID
Open the Quiz Google Sheet. In its URL, copy the part between /d/ and /edit.
Share this spreadsheet as Editor with the Google account that owns the Central Admin Apps Script if they are different accounts.

## 3) Update Central Admin Apps Script
1. Open the dedicated Central Admin Apps Script project used by the Central Admin Worker's GAS_URL.
2. Update the main code with the complete backend/central-admin/Code-COMPLETE.gs source from GitHub.
3. Update the Api.gs file with backend/central-admin/Api.gs. Keep only one doPost(e) router in this Apps Script project.
4. Add this temporary wrapper in the Apps Script editor, replacing the placeholder with the Quiz Spreadsheet ID:

function connectQuizSheetOnce() {
  return configureQuizSpreadsheet("PASTE_SPREADSHEET_ID_HERE");
}

5. Select connectQuizSheetOnce and Run. After success, the ID is saved in Script Properties. You may remove the wrapper.
6. If setupCentralAdmin() has already been run, do not run it again.
7. Deploy → Manage deployments → Edit → New version → Deploy. Ensure the Central Admin Worker's GAS_URL still points to this deployment's /exec URL.

## 4) Update Cloudflare Worker
1. Cloudflare Dashboard → Workers & Pages → pbrsbt-central-admin.
2. Replace the Worker source with the complete cloudflare/central-admin-worker.js file from GitHub.
3. Save and Deploy.
4. Verify the existing GAS_URL environment variable points to the Central Admin Apps Script /exec URL.

## 5) Test
- Main Admin: https://pbrsbtofficial-tech.github.io/PBRSBT-Trust-app/admin.html
- Login using an authorized Admin Google account.
- In Quiz Management, press Refresh.
- Submit a test application with UTR: it should appear as অপেক্ষমাণ.
- Approve only after verifying the transaction in the UPI/bank statement; status becomes যাচাই হয়েছে.
- Submit a test application without UTR: it should appear as পেমেন্ট বাকি.

Important: An applicant-entered UTR or checkbox does not prove payment receipt. Approve only after the transaction is confirmed in the bank/UPI statement.