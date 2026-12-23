# শিক্ষার আলো — GitHub Pages Native UI + Worker API

এই branch-এ `shikshar-alo.html` এখন আর Apps Script iframe ব্যবহার করে না। UI GitHub Pages-এই রেন্ডার হয়। API কলের পথ:

GitHub Pages → Cloudflare Worker → Apps Script Web App → Google Sheet

## ১) Cloudflare Worker deploy

1. Cloudflare Dashboard → Workers & Pages → Create → Worker।
2. `cloudflare/shikshar-alo-worker.js` ফাইলের সম্পূর্ণ কোড Worker editor-এ paste করে Deploy করুন।
3. Worker → Settings → Variables and Secrets-এ `GAS_URL` নামে variable যোগ করুন; value হবে আপনার Apps Script Web App-এর /exec URL। এটি Secret হিসেবে রাখুন।
4. Deploy URL কপি করুন (যেমন `https://worker-name.account.workers.dev`)।

## ২) Frontend-এ Worker URL বসান

`shikshar-alo.html`-এ `SHIKSHAR_API_BASE`-এর placeholder-এর জায়গায় আপনার Worker URL বসান এবং GitHub-এ commit করুন।

## ৩) Apps Script API router

`apps-script/education/ApiRouter.gs`-এর কোডটি সেই Apps Script project-এ যোগ করুন যেখানে প্রকৃত registration/login/payment/dashboard functions আছে। এই router নিজে ওই business functions তৈরি করে না; সেগুলি একই Apps Script project-এ আগে থেকেই থাকতে হবে।

তারপর Deploy → Manage deployments → Edit → New version → Deploy করুন। Web App access সেটিংস এমন হতে হবে যাতে Worker অনুরোধ পাঠাতে পারে; business function-গুলিতে token/role যাচাই অবশ্যই server-side-এ থাকতে হবে।

## নিরাপত্তা ও অসম্পূর্ণ কাজ

- এই repository-র `apps-script/education/Code.gs` বর্তমানে কেবল Sheet headers ও health-check তৈরি করে। এটি পূর্ণ student/payment backend নয়।
- আপনার দেওয়া সম্পূর্ণ backend code-টি Apps Script project-এ থাকলে তবেই ApiRouter কাজ করবে। repository-র placeholder Code.gs দিয়ে লগইন/পেমেন্ট চালু হবে না।
- Admin password frontend বা GitHub-এ রাখবেন না; আগের প্রকাশিত password পরিবর্তন করে Script Properties-এ রাখুন।
- `createTeacherOnce`-এর মতো account-creation helper-কে public API route-এ যোগ করবেন না।
- Student photo Drive-এ public link হিসেবে share না করে private রাখুন।
- Deploy ও পরীক্ষা না হওয়া পর্যন্ত live registration/payment flow চালু হয়েছে বলে ধরে নেবেন না।
