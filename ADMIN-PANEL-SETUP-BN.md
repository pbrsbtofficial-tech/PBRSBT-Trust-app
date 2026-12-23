# শিক্ষার আলো Admin Panel সেটআপ

এই পরিবর্তনে Admin Login-এর Dashboard-এ **ঘোষণা ও অপশন** নামে একটি নতুন ট্যাব যোগ হয়েছে।

## 1. Apps Script-এ backend file যোগ করুন
1. বিদ্যমান শিক্ষার আলো Apps Script project খুলুন।
2. বাম পাশে **+ → Script** চাপুন।
3. ফাইলের নাম দিন `AdminContent`।
4. GitHub-এর `apps-script/education/AdminContent.gs` ফাইলের সম্পূর্ণ কোড কপি করে এখানে পেস্ট করুন।
5. Save করুন।

## 2. API Router আপডেট করুন
1. Apps Script-এর `ApiRouter.gs` খুলুন।
2. GitHub-এর `apps-script/education/ApiRouter.gs`-এর সম্পূর্ণ নতুন কোড দিয়ে পুরোনো কোড প্রতিস্থাপন করুন।
3. Save করুন।

নতুন API action: `getPublicContent`, `adminGetContent`, `adminSaveAnnouncement`, `adminDeleteAnnouncement`, `adminSaveOption`, `adminDeleteOption`।

## 3. Apps Script Web App update করুন
**Deploy → Manage deployments → পুরোনো Web App → Edit → New version → Deploy**।
আগের Web App URL অপরিবর্তিত রাখুন।

## 4. Cloudflare Worker update করুন
GitHub-এর `cloudflare/shikshar-alo-worker.js`-এর নতুন কোড Cloudflare Worker-এ পেস্ট করে Deploy করুন। `GAS_URL` Secret পরিবর্তন করবেন না।

## 5. GitHub Pages update
`shikshar-alo.html` commit হওয়ার পর Pages deploy শেষ হলে অ্যাপ Refresh করুন।

## ব্যবহার
- Admin Login করে Dashboard-এ **ঘোষণা ও অপশন** ট্যাব খুলুন।
- Announcement-এ শিরোনাম, বিবরণ, Draft/Published এবং ঐচ্ছিক শুরুর/শেষের সময় দিন।
- App Option-এ বাটনের নাম, বিবরণ, ঐচ্ছিক URL, Draft/Published ও ক্রম দিন।
- Edit করে পরিবর্তন করুন; Delete করলে স্থায়ীভাবে মুছে যাবে।
- Published ঘোষণা/Option শিক্ষার্থীদের Home page-এ দেখাবে।

## নিরাপত্তা
Admin content read/write endpoint-এ server-side `getDashboard(token)` দিয়ে Admin role যাচাই হয়। Apps Script project-এ `getDashboard`-এর বিদ্যমান session validation অক্ষত থাকতে হবে। Student বা Teacher role এই content পরিচালনা করতে পারবে না।
