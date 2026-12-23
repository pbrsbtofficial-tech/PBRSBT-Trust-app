# সদস্য অনুমোদন ও Activation — বাস্তবায়ন অবস্থা

এই কাজটি Central Admin-এর **নতুন ও আলাদা** Google Apps Script project-এর জন্য। পুরোনো Member Application এবং Digital ID Card project, deployment, Sheet বা URL পরিবর্তন করা হয়নি।

## GitHub-এ যোগ করা ফাইল

- `backend/central-admin/Code-COMPLETE.gs` — উপরের তিনটি অংশ একত্রে রাখা single-file bundle; নতুন Apps Script project-এ একবারে কপি করার সুবিধার জন্য
- আলাদা source হিসেবে `Code.gs`, `MemberAccess.gs`, `Api.gs`-ও রাখা আছে
- `cloudflare/central-admin-worker.js` — Central Admin-এর জন্য আলাদা CORS proxy Worker source

**এগুলো GitHub source code; Google Apps Script বা Cloudflare-এ deploy করা হয়নি।** তাই এখনই live member approval চালু হয়েছে বলা যাবে না।

## পরিকল্পিত সদস্য প্রবেশ

1. সদস্য Member Sheet-এ থাকা মোবাইল নম্বর দিয়ে activation-এর আবেদন করবেন।
2. Primary Admin/Sub-Admin-এর `members.review` permission থাকলে Admin মোবাইল নম্বরটি Member Sheet-এ খুঁজে matching details দেখতে পারবেন।
3. Admin একবারের ৮-সংখ্যার activation code তৈরি করবেন। আগের unused code বাতিল হবে। Admin code-টি সদস্যকে ফোনে/সরাসরি দেবেন—SMS service লাগবে না।
4. সদস্য মোবাইল + code দিয়ে স্বল্পমেয়াদি activation ticket পাবেন। Code একবার ব্যবহার হলেই consumed হবে; ticket-এর মেয়াদ ২৪ ঘণ্টা, যাতে সদস্য email verification সম্পন্ন করতে পারেন।
5. সদস্য verified Firebase account তৈরি করার পরে ticket দিয়ে Firebase UID-কে MemberAccounts-এ যুক্ত করা হবে।
6. এরপর প্রতিবার লগইনে server-side `getMemberAccessStatus` দিয়ে অনুমোদন যাচাই না হওয়া পর্যন্ত Member Home-এর private data দেখানো হবে না।

## সেটআপের আগে যা দরকার

1. Google Apps Script-এ **নতুন standalone project** খুলে `Code-COMPLETE.gs`-এর সম্পূর্ণ code নতুন project-এর `Code.gs`-এ একবারে paste করতে হবে। আলাদা তিনটি ফাইল ব্যবহার করলে `Code.gs`, `MemberAccess.gs`, `Api.gs`—সব একই project-এ যোগ করতে হবে; দুই পদ্ধতি একসঙ্গে ব্যবহার করবেন না।
2. যে Google account দিয়ে project চালাবেন, সেই account-কে Restricted Member Sheet পড়ার অনুমতি থাকতে হবে। Member Sheet ID code-এ দেওয়া আছে; tab GID 0 এবং header `Mobile No` ধরে লেখা।
3. Apps Script editor-এ `setupCentralAdmin()` একবার Run করে permission authorize করতে হবে। এটি private Admin spreadsheet তৈরি করবে; Sheet Restricted-ই রাখবেন।
4. Web App deploy করতে হবে **Execute as: Me** দিয়ে। Web App URL access setting নির্বাচন করতে হবে যেন API-তে পৌঁছানো যায়; endpoint public URL হলেও প্রতিটি privileged request-এ Firebase token ও server-side role যাচাই হবে। Public pre-auth endpoint শুধু mobile + one-time code যাচাই করে, এবং rate limit প্রয়োগ করে।
5. Cloudflare-এ আলাদা Worker তৈরি করে `cloudflare/central-admin-worker.js` deploy করতে হবে; Worker-এর `GAS_URL` secret-এ এই নতুন Central Admin Web App URL বসাতে হবে। Shikshar Alo Worker বা তার `GAS_URL` পরিবর্তন করবেন না।
6. Firebase-এ email verification চালু/পরীক্ষা করতে হবে। Activation UI email verification-এর পরে একবারের ticket দিয়ে Firebase UID-কে সদস্য হিসেবে যুক্ত করে।
7. Test data দিয়ে code expiry, single-use, wrong-code rate limit, unauthorized Admin denial, revoked Sub-Admin denial এবং member UID binding পরীক্ষা করতে হবে।

## এখনো অসম্পূর্ণ / গুরুত্বপূর্ণ সীমা

- `central-admin-config.js`-এ আলাদা Central Admin Cloudflare Worker-এর deploy করা URL বসাতে হবে। বর্তমানে URL ফাঁকা; কোনো URL অনুমান করা হয়নি।
- নতুন Central Admin Apps Script project তৈরি করে `Code-COMPLETE.gs` paste, `setupCentralAdmin()` চালানো, Web App deploy এবং Worker deploy এখনো বাকি।
- Member activation UI (`activate.html` / `activate.js`) এবং Admin member lookup/Activation Code UI যুক্ত হয়েছে; কিন্তু endpoint deploy না হওয়া পর্যন্ত কাজ করবে না।
- Member Home এখন server-side approval API থেকে `approved: true` না পেলে service cards দেখায় না। API URL ফাঁকা থাকলেও fail-closed থাকে।
- Admin dashboard server-side `listAdmins` যাচাই সফল না হলে privileged dashboard দেখায় না। Sub-Admin management UI এখনো placeholder।
- Apps Script token verification Google `tokeninfo` endpoint ব্যবহার করে; quota/availability সীমা আছে। Production launch-এর আগে security ও load test দরকার।
- Member Sheet-এর প্রথম tab GID 0 এবং `Mobile No` header বাস্তবে মিলিয়ে নিতে হবে।
- Cloudflare Worker-এর Origin check CORS নিয়ন্ত্রণ মাত্র, authentication নয়। Authorization Apps Script-এ করতে হবে।
- Member activation ticket ২৪ ঘণ্টা পর্যন্ত বৈধ এবং একবার ব্যবহারযোগ্য। Frontend ticket-টি শুধু tab session-এ `sessionStorage`-এ রাখে, localStorage-এ নয়।
- পুরোনো Member Application ও Digital ID Card-এর Apps Script project, Sheet বা deployment পরিবর্তন করা হয়নি।
- Firebase Spark plan-এই থাকবে; Blaze billing বা Firebase Cloud Functions ব্যবহার করা হবে না।

**বর্তমান অবস্থা: backend ও frontend source GitHub feature branch-এ আছে; Apps Script/Worker deployment, API URL configure, বাস্তব test এবং production release এখনো বাকি।**
