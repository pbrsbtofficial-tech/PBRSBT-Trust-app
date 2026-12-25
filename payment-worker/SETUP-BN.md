# PBRSBT নিরাপদ পেমেন্ট API — প্রস্তুতি

এই ফোল্ডারটি **প্রস্তুতিমূলক সার্ভার কোড**। এটি এখনো deploy করা হয়নি এবং লাইভ পেমেন্ট গ্রহণ করে না।

## বর্তমান বাধা
ট্রাস্টের PAN, Trust Deed/Gazette Notification এবং ট্রাস্টের ব্যাংক অ্যাকাউন্ট—তিনটিই এখন নেই। Razorpay-এর প্রকাশিত Trust KYC তালিকায় Trust Deed বা Gazette Notification, Trust PAN, ব্যাংক অ্যাকাউন্ট নম্বর/IFSC এবং authorised signatory-র নথি চাওয়া হয়। তাই এই নথি ছাড়া ট্রাস্টের নামে লাইভ merchant activation/settlement করা যাবে না। ব্যক্তিগত merchant account-এ ট্রাস্টের টাকা নেওয়ার জন্য ভুল পরিচয় ব্যবহার করবেন না।

## Cloudflare-এ পরবর্তী সেটআপ
1. Cloudflare Dashboard → Workers & Pages → Create Worker; নাম দিন `pbrsbt-payment-api`।
2. এই `src/worker.js` কোড deploy করুন।
3. D1 → Create database → `pbrsbt-payments`; SQL Console-এ `schema.sql` চালান।
4. Worker Settings → Bindings-এ D1 binding name `DB` যোগ করুন।
5. Worker Settings → Variables and Secrets-এ Secret হিসেবে যোগ করুন: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`। এগুলি এখনো নেই; merchant approval-এর পরই পাবেন। GitHub-এ কখনো রাখবেন না।
6. Razorpay Dashboard থেকে webhook URL দিন: `https://YOUR-WORKER.workers.dev/api/razorpay-webhook`; `payment.captured` ও `order.paid` event বেছে নিন।
7. `wrangler.toml.example`-এর database ID-টি Cloudflare-এর আসল D1 ID দিয়ে বদলাতে হবে।

## API
- `POST /api/create-order` — নাম, মোবাইল ও ঐচ্ছিক ইমেল নিয়ে ₹25-এর order তৈরি করে।
- `GET /api/order-status?order_id=...` — webhook-এ যাচাই করা payment status ফেরায়।
- `POST /api/razorpay-webhook` — HMAC signature যাচাই করে captured payment-কে paid করে; duplicate event আটকায়।

## গুরুত্বপূর্ণ অসম্পূর্ণ কাজ
- Worker URL তৈরি ও deploy করা হয়নি।
- Razorpay merchant account/API secrets নেই; তাই test/live order এখনো চলবে না।
- Frontend checkout integration, status polling, email receipt sender, admin dashboard এবং refund/failed-payment flow এখনো যুক্ত নয়।
- Live payment চালুর আগে end-to-end test, privacy notice, data retention policy এবং access controls যাচাই করতে হবে।
