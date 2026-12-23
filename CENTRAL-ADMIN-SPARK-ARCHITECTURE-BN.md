# Central Admin Panel — Spark-compatible architecture (বাংলা)

## লক্ষ্য
Sanatan Trust App-এর জন্য আলাদা Central Admin তৈরি করা। Member Application ও Digital ID Card-এর বর্তমান Apps Script project, spreadsheet, code এবং deployment অপরিবর্তিত থাকবে.

## বর্তমান অবস্থার ভিত্তি
- Member Application আলাদা Apps Script Web App; এটি application sheet-এ ১৮টি কলামে আবেদন, ছবি ও ID proof URL সংরক্ষণ করে।
- Digital ID Card আলাদা Apps Script Web App; এটি Copy of Members sheet থেকে ID/mobile দিয়ে সদস্যের তথ্য ফেরত দেয়।
- Firebase project sanatan-trust-app বর্তমানে Spark plan-এ। Firebase Cloud Functions ব্যবহার করা হবে না, কারণ Functions deploy করতে Blaze প্রয়োজন।
- পুরোনো দুই Web App-এর URL-কে Central Admin-এর authentication হিসেবে ব্যবহার করা হবে না।

## প্রস্তাবিত বিনামূল্যের নকশা
1. Frontend: বর্তমান GitHub Pages app-এ আলাদা Central Admin UI; login Firebase Authentication Email/Password দিয়ে।
2. Backend: আলাদা Google Apps Script project, আলাদা Admin database spreadsheet-সহ। পুরোনো দুই Apps Script project-এ কোনো কোড যোগ/পরিবর্তন নয়।
3. Token verification: প্রতিটি protected request-এ Firebase ID token backend-এ পাঠাতে হবে। Backend Firebase Identity Toolkit accounts:lookup endpoint-এ token যাচাই করবে; শুধু token decode, email string, CORS বা Origin check-কে authentication ধরা যাবে না।
4. Role source: নতুন Admin database-এর private Admins tab-এ UID, email, role, active status এবং permissions থাকবে। Frontend থেকে পাঠানো role/permission কখনো বিশ্বাস করা যাবে না।
5. Primary Admin bootstrap: কেবল এই allowlist-এ থাকা verified account-গুলো প্রথম Primary Admin হিসেবে যোগ করা যাবে: pbrsbtofficial@gmail.com এবং sanjoyartofliving@gmail.com। Backend-এ bootstrap allowlist স্থির থাকবে; browser থেকে Primary Admin তৈরি করা যাবে না।
6. Sub-Admin: Primary Admin backend-এর মাধ্যমে Sub-Admin তৈরি/নিষ্ক্রিয় এবং নির্দিষ্ট permission দিতে পারবেন। প্রতিটি কাজ audit log-এ লেখা হবে।
7. Data access: প্রথম পর্যায়ে Central Admin শুধু Admin database এবং অনুমোদিত, ন্যূনতম প্রয়োজনীয় application তথ্য দেখাবে। Member Sheet, photo বা ID-proof public করা যাবে না। পুরোনো Web App-এর search function দিয়ে admin access করা হবে না।
8. Activation: ভবিষ্যতে সদস্য activation চালু হলে random one-time code, মেয়াদ, attempt limit, একবার ব্যবহার, এবং audit record backend-এ enforce করতে হবে। SMS OTP বা paid SMS gateway লাগবে না; code offline/phone-এ দেওয়া যেতে পারে।

## প্রথম পর্যায়ের Modules
- Admin login ও role/permission
- Admin/Sub-Admin management
- Audit log
- Member Application list/review — কেবল নিরাপদ read-only integration যাচাইয়ের পর
- পরবর্তী পর্যায়ে Education, donation/accounts, events/content এবং reports

## নিরাপত্তা বাধ্যবাধকতা
- Firebase ID token server-side verify করতে হবে; issuer, audience, expiry, UID এবং verified identity নিশ্চিত করতে হবে।
- প্রতিটি API action-এ backend role ও granular permission পরীক্ষা করবে।
- Apps Script web app URL public হলেও token ছাড়া protected data/action দেওয়া যাবে না।
- Rate limit/attempt limit, input validation, HTML escaping, file access control এবং audit logging লাগবে।
- Spreadsheet ও Drive folder private থাকবে; public sharing নয়।
- Secret, service-account key বা private token GitHub/frontend-এ রাখা যাবে না।
- Apps Script quota/locking ও concurrent update পরীক্ষা করতে হবে।
- কোনো ব্যবস্থাকেই unhackable বলা যাবে না।

## বাস্তবায়নের ধাপ
1. আলাদা Admin spreadsheet এবং আলাদা Apps Script project তৈরি।
2. Backend-এ Firebase token verification ও role authorization তৈরি।
3. Primary Admin bootstrap ও Sub-Admin permission APIs তৈরি।
4. Admin UI-কে backend-এর সঙ্গে যুক্ত করে test accounts দিয়ে পরীক্ষা।
5. Application sheet-এর header/consent/access যাচাই করে read-only review integration।
6. Approval/status workflow যোগ করার আগে আলাদা backup এবং স্পষ্ট অনুমোদন; পুরোনো application submit flow অপরিবর্তিত থাকবে।
7. Security test, quota test এবং user acceptance-এর পরেই deployment।

## এখনো যা জানা/অনুমোদিত নয়
- Member Application ও Digital ID spreadsheet-এর পূর্ণ header/column ownership এবং access permissions।
- Application approval-এর জন্য কোন status/decision fields ব্যবহার হবে।
- Digital ID data-এর admin-side matching policy।
- Central Admin backend-এর নতুন spreadsheet/project এখনও তৈরি হয়নি।

## Deployment সতর্কতা
এই নথি architecture specification মাত্র। কোনো GAS project, Worker, Firebase setting, spreadsheet, legacy code বা production deployment পরিবর্তন করা হয়নি। Firebase Blaze billing চালু করা হবে না।
