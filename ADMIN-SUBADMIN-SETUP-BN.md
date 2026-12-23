# Admin ও Sub-Admin ব্যবস্থা (বাংলা)

## নির্ধারিত Primary Admin
- pbrsbtofficial@gmail.com
- sanjoyartofliving@gmail.com

দুটি অ্যাকাউন্টেই Firebase Authentication-এ Email/Password বা Google sign-in দিয়ে প্রবেশ করতে হবে এবং ইমেইল verified থাকতে হবে। `syncMyAdminAccess` callable function চালালে কেবল এই দুই ঠিকানার verified account-এ Primary Admin claim বসবে। শুধু ইমেইল মিললেই লগইন ছাড়াই কোনো অনুমতি দেওয়া হয় না।

## Sub-Admin-এর অনুমতি
Primary Admin একটি আগে থেকে Firebase-এ নিবন্ধিত ও verified ইমেইলকে Sub-Admin করতে পারবেন। অনুমতি:
- `members_read` — সদস্যের তথ্য দেখা
- `members_approve` — সদস্য অনুমোদনের কাজ
- `content_manage` — সাইটের কনটেন্ট পরিচালনা
- `payments_review` — পেমেন্ট যাচাই
- `reports_view` — রিপোর্ট দেখা

এক বা একাধিক অনুমতি বেছে দেওয়া যায়। Sub-Admin অন্য কাউকে Sub-Admin করতে বা Primary Admin-এর অনুমতি পরিবর্তন করতে পারবেন না। Primary Admin যেকোনো Sub-Admin-এর access প্রত্যাহার করতে পারবেন।

## Backend callable functions
- `syncMyAdminAccess()`: নিজের Primary Admin claim সক্রিয় করা (শুধু নির্ধারিত verified email)।
- `adminListSubAdmins()`: Sub-Admin তালিকা দেখা।
- `adminSetSubAdmin({ email, permissions })`: Sub-Admin তৈরি/অনুমতি বদলানো।
- `adminRemoveSubAdmin({ uid })`: Sub-Admin access প্রত্যাহার।
- `adminSetUserRole({ uid, role })`: সাধারণ সদস্যের role পরিবর্তন; Primary Admin-দের জন্য সংরক্ষিত।

## গুরুত্বপূর্ণ অবস্থা
এই branch-এ backend callable function এবং `admin.html` / `admin.js`-এর Sub-Admin management screen যোগ করা হয়েছে; মূল পাতায় Admin Panel-এর লিংকও আছে। তবে পরিবর্তনগুলো এখনো Firebase-এ deploy বা GitHub Pages-এর live branch-এ প্রকাশ করা হয়নি। Deploy করার আগে Functions-এর dependency ও project billing/plan যাচাই করতে হবে। প্রতিটি সংবেদনশীল callable function-এ server-side Primary Admin যাচাই আছে; UI-তে বাটন লুকানো নিরাপত্তার বিকল্প নয়।
