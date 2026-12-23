# নতুন Central Admin Apps Script সেটআপ (বাংলা)

## গুরুত্বপূর্ণ
এটি একটি **নতুন standalone Apps Script project**। পুরোনো Member Application এবং Digital ID Card Apps Script project খুলবেন না, সেখানে কোনো কোড পেস্ট করবেন না। Firebase Blaze billing চালু করার প্রয়োজন নেই।

## কোন কোড পেস্ট করবেন
শুধু `Code-COMPLETE.gs` ফাইলের সম্পূর্ণ কোড নতুন project-এর `Code.gs` ফাইলে পেস্ট করবেন। একই সঙ্গে আলাদা করে `MemberAccess.gs` বা `Api.gs` পেস্ট করবেন না—এগুলো complete bundle-এর মধ্যেই আছে। এতে duplicate function তৈরি হবে না।

কোড: https://github.com/pbrsbtofficial-tech/PBRSBT-Trust-app/blob/feature/sanatan-trust-auth-education/backend/central-admin/Code-COMPLETE.gs

## ধাপ ১ — নতুন project তৈরি
1. https://script.google.com/home/projects/create খুলুন।
2. Google account দিয়ে sign in করুন।
3. Project name দিন: `PBRSBT Central Admin`।
4. বাম পাশে `Code.gs` খুলে আগের sample code মুছে ফেলুন।
5. উপরের GitHub কোডের সম্পূর্ণ অংশ কপি করে `Code.gs`-এ পেস্ট করুন।
6. Save করুন।

## ধাপ ২ — প্রাথমিক setup
1. উপরের function dropdown থেকে `setupCentralAdmin` নির্বাচন করুন।
2. Run চাপুন।
3. Google permission চাইলে আপনার নিজের Google account দিয়ে review করে Allow করুন।
4. Run সফল হলে Execution log-এ তৈরি হওয়া private spreadsheet URL দেখাবে।
5. Spreadsheet-টি Restricted রাখুন; “Anyone with the link” করবেন না।

এই setup private Admins, AuditLog, Settings sheet তৈরি করবে। MemberAccess টেবিল প্রথম প্রয়োজনের সময় তৈরি হবে।

## ধাপ ৩ — Web App deployment
শুধু setup সফল হওয়ার পর:
1. Deploy → New deployment নির্বাচন করুন।
2. Type হিসেবে Web app নির্বাচন করুন।
3. Execute as: **Me** নির্বাচন করুন।
4. Who has access: **Anyone** নির্বাচন করুন (যদি আপনার Workspace policy অনুমতি দেয়)।
5. Deploy চাপুন এবং Web App URL কপি করে নিরাপদে রাখুন।

এই URL-টি public endpoint হলেও API-র privileged action-এ Firebase ID token server-side যাচাই হয়। URL-টি GitHub-এ commit করবেন না। যদি “Anyone” অপশন না থাকে, থামুন—অন্য access setting বেছে নিয়ে অনুমান করে deploy করবেন না।

## ধাপ ৪ — পরীক্ষা
- প্রথমে শুধু setup execution সফল হয়েছে কি না নিশ্চিত করুন।
- Deploy URL তৈরি হলেও Cloudflare Worker configure না করা পর্যন্ত website-এর নতুন member approval flow সম্পূর্ণ কাজ করবে না।
- Worker-এর `GAS_URL` secret-এ এই Web App URL বসাতে হবে; তারপর Worker deploy করে frontend-এর Central Admin API URL configure করতে হবে।
- পুরোনো Shikshar Alo Worker বা পুরোনো Apps Script URL ব্যবহার করবেন না।

## নিরাপত্তা
- Password, Firebase service-account key, token বা private spreadsheet link কাউকে পাঠাবেন না।
- Apps Script deployment “Execute as Me” রাখুন।
- Member Sheet এবং Central Admin spreadsheet Restricted রাখুন।
- Firebase Spark plan-এই থাকুন; Blaze billing চালু করবেন না।
- setup বা deployment-এ কোনো error এলে error text (কোনো token/URL/secret ছাড়া) জানিয়ে থামুন।
