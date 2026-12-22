# Firebase সেটআপ (বাংলা)

এই ধাপগুলো সম্পন্ন না হওয়া পর্যন্ত Login/Registration production-এ চালু হবে না।

## ১. Firebase project
1. https://console.firebase.google.com/ খুলে একটি project তৈরি করুন।
2. Authentication → Sign-in method থেকে **Email/Password** চালু করুন।
3. Project settings → Your apps → Web app তৈরি করে Firebase web config সংগ্রহ করুন।
4. apiKey, authDomain, projectId, appId ওয়েব অ্যাপে ব্যবহারযোগ্য public config; service-account private key কখনো ওয়েবসাইটে বা GitHub-এ দেবেন না।

## ২. Cloud Functions
1. Firebase project-এ Blaze plan সক্রিয় করুন (Cloud Functions deploy করতে billing account লাগতে পারে)।
2. Google Cloud Console-এ Google Sheets API enable করুন।
3. Cloud Functions runtime service account-এর email খুঁজে নিন।
4. Admin Management spreadsheet-টি ওই service-account email-এ **Editor** হিসেবে Share করুন। Sheet-টি Public করবেন না।
5. Firebase CLI দিয়ে backend/functions deploy করুন। SANATAN_TRUST_SHEET_ID environment variable-এ আপনার Spreadsheet ID দিন:
   1qKby3S0xv_EmqHTAjYIxw-OzWBcu63BTtD_VtvRmNV4
6. Deploy করার আগে Firebase CLI-তে সঠিক project select করুন।

## ৩. Admin ও অনুমতি
- নতুন ব্যবহারকারী নিজে শুধু general_user, student, অথবা teacher role চাইতে পারবেন; আবেদন প্রথমে pending থাকবে।
- admin role public registration form থেকে দেওয়া যাবে না। প্রথম Admin-কে project owner নিরাপদে Firebase Admin SDK/বিশ্বস্ত server-side script দিয়ে custom claim দিতে হবে।
- Google Sheet-এর access শুধু Admin-দের দিন; Cloud Functions-এর service account-কে Sheet-এ Editor access দিতে হবে যাতে server row লিখতে পারে।
- Password, password hash, OTP, ID token, refresh token বা private key Google Sheet-এ রাখবেন না।

## ৪. বর্তমান কাজের অবস্থা
এই commit-এ secure server-side profile registration ও Admin role assignment-এর ভিত্তি যোগ হয়েছে। Firebase web config, Firebase project deployment, Admin provisioning, login UI wiring, course management এবং LiveKit integration আলাদা deployment/configuration ধাপ; এগুলো এখনো live হয়নি।
