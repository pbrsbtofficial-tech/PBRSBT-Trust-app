# Sanatan Trust Central Admin — নিরাপদ বাস্তবায়ন পরিকল্পনা

## বর্তমান অবস্থা (২০২৬-১২-২৪)

এই branch-এর Admin UI এখনো production-ready নয়। `admin.js` Firebase Callable Cloud Functions ব্যবহার করে; Firebase Spark plan-এ Cloud Functions deploy করা যায় না। তাই এই UI-কে চালু বলে গণ্য করবেন না এবং `backend/functions` deploy করার চেষ্টা করবেন না যতক্ষণ না billing/hosting architecture অনুমোদিত হয়।

## অপরিবর্তিত রাখতে হবে

- বিদ্যমান Member Application workflow
- বিদ্যমান Digital ID Card workflow
- সংশ্লিষ্ট পুরোনো Apps Script deployment, Sheet, URL এবং data schema

এই দুই legacy workflow-এর ফাইল/ডেটা এই কাজের অংশ নয়। কোনো migration বা replacement করা যাবে না।

## যাচাইকৃত বর্তমান সংযোগ

- Firebase project: `sanatan-trust-app`; বর্তমান billing plan Spark
- Google Apps Script-এর একটি profile endpoint `auth.js`-এ আছে; এটি Firebase ID token পাঠায় `no-cors` পদ্ধতিতে। Browser response opaque, তাই UI-তে Sheet write নিশ্চিত হয়েছে বলা যায় না।
- শিক্ষার আলো-এর আলাদা Apps Script ও Cloudflare Worker আছে। Worker বর্তমানে শুধু Origin allowlist এবং action allowlist পরীক্ষা করে; এগুলো authentication নয়।
- Trust management-এর `backend/google-apps-script/Code.gs` কেবল একটি নতুন management Sheet তৈরি করে। এটি পূর্ণ Admin API নয়।
- Donations, finance, events এবং legacy member approval-এর জন্য এই branch-এ সম্পূর্ণ যাচাইকৃত Central API পাওয়া যায়নি।

## Primary Admin নীতি

প্রাথমিক Admin ইমেইল:
- `pbrsbtofficial@gmail.com`
- `sanjoyartofliving@gmail.com`

শুধু verified account এবং server-side যাচাইয়ের পর Primary Admin ক্ষমতা দিতে হবে। Frontend-এ email লুকিয়ে/দেখিয়ে কোনো permission কার্যকর করা যাবে না। Sub-Admin-এর প্রতিটি action server-side permission check করবে। Primary Admin ছাড়া কেউ Primary Admin তৈরি/পরিবর্তন/বাতিল করতে পারবে না।

## বিনা খরচে বাস্তবায়নের সীমা

- Firebase Spark-এ Cloud Functions নির্ভর সমাধান ব্যবহার করা যাবে না।
- Google Apps Script ও Cloudflare Workers free allowance-এর মধ্যে ব্যবহার করা যেতে পারে, তবে quota/rate limit মানতে হবে।
- Firebase ID token-এর signature, issuer, audience, expiry যাচাই ছাড়া Worker কোনো privileged request গ্রহণ করবে না।
- CORS/Origin একা authentication নয়।
- Member Sheet Restricted থাকবে; frontend বা GitHub-এ Sheet data, service-account key, shared secret রাখা যাবে না।
- Turnstile token server-side validate, rate limit, audit log, one-time activation code expiry ও atomic consume প্রয়োজন।
- কোনো সিস্টেমকে “১০০% hack-proof” বলা যাবে না।

## বাস্তবায়নের ক্রম

1. **Inventory:** legacy Member Application ও Digital ID-এর বর্তমান Apps Script project/deployment/permissions read-only ভাবে শনাক্ত করা।
2. **Backend design:** Cloudflare Worker-এ Firebase ID token verification এবং role/permission enforcement; Apps Script-এ privileged actions-এর server-side authorization। Worker থেকে GAS-এ private shared-secret authentication ছাড়া direct bypass ঠেকানো যাবে না।
3. **Admin identity:** Primary Admin allowlist; Sub-Admin create/revoke ও granular permission; সব action audit log।
4. **Member approval:** বিদ্যমান Member Sheet private রেখেই lookup; admin-only matching details; offline one-time activation code, expiry ও single-use।
5. **Modules:** Shikshar Alo, donations/accounts, events/content এবং reports—প্রতিটির existing backend/API যাচাই করে ধাপে ধাপে যুক্ত করা। API না থাকলে আলাদা নতুন endpoint তৈরি; legacy workflow পরিবর্তন নয়।
6. **Test:** আলাদা test data ও non-production deployment-এ auth, permission, abuse/rate limit, data privacy, rollback পরীক্ষা।
7. **Deploy:** সব পরীক্ষা সফল এবং Primary Admin-এর স্পষ্ট অনুমোদনের পরেই production deployment।

## Deployment সতর্কতা

এই branch-এর GitHub commit নিজে থেকে Cloudflare Worker বা Google Apps Script update করে না। Cloudflare/GAS dashboard-এ আলাদা করে code/deployment update করতে হয়। বর্তমান পর্যায়ে কোনো production deployment অনুমোদিত বা সম্পন্ন নয়।
