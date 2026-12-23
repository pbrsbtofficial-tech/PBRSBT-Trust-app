# PBRSBT Central Admin — Spark-compatible setup

এই ফোল্ডারটি একটি **নতুন ও আলাদা Google Apps Script project**-এর জন্য। পুরোনো Member Application এবং Digital ID Card project-এ কোনো ফাইল যোগ বা পরিবর্তন করবেন না।

## GitHub-এ যা রাখা হয়েছে
- `Code.gs`: Central Admin-এর প্রাথমিক server-side foundation
- `SETUP-BN.md`: সেটআপ, সীমাবদ্ধতা ও নিরাপত্তা নির্দেশিকা

## এই foundation কী করে
- Firebase project `sanatan-trust-app`-এর ID token server-side-এ যাচাই করে (Google tokeninfo endpoint ব্যবহার করে)।
- Primary Admin allowlist:
  - `pbrsbtofficial@gmail.com`
  - `sanjoyartofliving@gmail.com`
- Private Admins, AuditLog ও Settings sheet তৈরি করে।
- Primary Admin-কে Sub-Admin তৈরি/নিষ্ক্রিয় করার প্রাথমিক API দেয়।
- Sub-Admin-এর granular permission তালিকা রাখে এবং server-side permission check করে।
- Firebase Spark plan-এ Google Apps Script + Google Sheets দিয়ে চলে; Firebase Cloud Functions/Blaze প্রয়োজন হয় না।

## এখনো কী করা হয়নি
- এটি সম্পূর্ণ Central Admin UI নয়।
- Member Application / Digital ID-এর সঙ্গে কোনো live integration করা হয়নি।
- Donation, accounts, events, education, reports-এর live APIs এখনো সংযুক্ত নয়।
- কোনো Google Sheet বা Apps Script deploy করা হয়নি।
- Tokeninfo endpoint-এর quota/availability সীমা আছে; production-এ ব্যবহার করার আগে load/security test দরকার।

## সেটআপ (নতুন project-এ, পুরোনো project নয়)
1. Google Apps Script-এ নতুন standalone project তৈরি করুন।
2. এই ফোল্ডারের `Code.gs` কপি করে নতুন project-এর `Code.gs`-এ রাখুন।
3. Save করে editor থেকে `setupCentralAdmin()` একবার Run করুন এবং permissions authorize করুন।
4. তৈরি হওয়া Spreadsheet-টি Restricted রাখুন; কোনো public link access দেবেন না।
5. Deploy করার আগে test account দিয়ে token verification, role denial, Sub-Admin revocation এবং audit log পরীক্ষা করুন।
6. সফল পরীক্ষার আগে production URL প্রকাশ করবেন না।

## নিরাপত্তা সতর্কতা
- Apps Script Web App হলে deployment access policy খুব সতর্কভাবে নির্বাচন করতে হবে।
- Browser থেকে পাঠানো role/permission কখনো বিশ্বাস করবেন না; প্রতিটি server method-এ token ও role যাচাই করতে হবে।
- Token URL/query string, logs বা GitHub-এ সংরক্ষণ করবেন না।
- এই প্রাথমিক সংস্করণে rate limiting, CAPTCHA/Turnstile, member approval workflow, activation-code issuance এবং legacy API proxy এখনো নেই।
- পুরোনো Member Application-এর ৬-সংখ্যার PIN এবং ব্যক্তিগত নথির URL সংবেদনশীল; Central Admin-এ প্রয়োজন ছাড়া কপি করবেন না।
- কোনো অবস্থাতেই Firebase Blaze billing চালু করবেন না।

**গুরুত্বপূর্ণ:** এই কোডটি GitHub-এ রাখা হয়েছে মাত্র। Google Apps Script-এ স্বয়ংক্রিয়ভাবে তৈরি বা deploy হয়নি, কারণ এই সংযোগে আপনার Google Apps Script অ্যাকাউন্টে deploy করার অনুমতি নেই।
\n\nসদস্য অনুমোদন workflow-এর জন্য `Code-COMPLETE.gs` এবং `MEMBER-APPROVAL-SETUP-BN.md` দেখুন।