# Google Sheet স্বয়ংক্রিয় তৈরি — Sanatan Trust

এই স্ক্রিপ্টটি আপনার Google অ্যাকাউন্টে **Sanatan Trust – Admin Management** নামে একটি Spreadsheet এবং প্রয়োজনীয় ৮টি tab তৈরি করবে।

## একবারের সেটআপ
1. Google অ্যাকাউন্টে সাইন-ইন করে https://script.google.com/ খুলুন।
2. **New project** নির্বাচন করুন।
3. ডিফল্ট `Code.gs`-এর লেখা মুছে এই ফোল্ডারের `Code.gs`-এর সম্পূর্ণ কোড বসান।
4. Save করুন।
5. Function তালিকা থেকে `createSanatanTrustAdminSheet` নির্বাচন করে **Run** চাপুন।
6. Google-এর অনুমতি চাইলে নিজের অ্যাকাউন্টে Spreadsheet তৈরি করার অনুমতি দিন।
7. Run শেষ হলে **Execution log**-এ তৈরি Sheet-এর URL পাবেন।

একই স্ক্রিপ্ট আবার চালালে নতুন Sheet তৈরি না করে আগের Sheet-এর URL দেখাবে।

## নিরাপত্তা
- এই Sheet-এ কখনো password, password hash, OTP, session token বা LiveKit secret রাখবেন না।
- Email/password authentication Firebase Authentication বা সমমানের নিরাপদ authentication provider দিয়ে করতে হবে।
- Sheet-এর মালিকানা ও অ্যাক্সেস Admin-এর নিয়ন্ত্রণে রাখুন।
- এই bootstrap কেবল Sheet ও tab/header তৈরি করে; এটি নিজে থেকে login, course approval বা live video চালু করে না। সেগুলোর জন্য backend/API, authentication এবং LiveKit credentials/configuration লাগবে।
