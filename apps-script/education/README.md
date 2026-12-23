# শিক্ষার আলো — Google Sheets Backend

এই ফোল্ডারে শিক্ষার আলো-এর আলাদা Google Spreadsheet-এর Apps Script source রাখা হয়েছে।

- Spreadsheet ID: `1GS48WXVToJ8xxSj2_YEpiKC7E3sRXb5vIolUD0vtpMk`
- Apps Script Web App: https://script.google.com/macros/s/AKfycbwvZAGhKC0D85xO5eNMzjcgAb-88Xt6q1_HwS12fi7R3Nh1EQTnrGJZQRRPIPfvYjKQ/exec

## সেটআপ

1. শিক্ষার আলো-এর Apps Script project খুলুন।
2. `Code.gs`-এর সম্পূর্ণ কোডের সঙ্গে এই ফাইলের `Code.gs` মিলিয়ে নিন; পুরোনো কোড থাকলে আগে backup নিন।
3. Apps Script editor-এ `setupEducationSheets` নির্বাচন করে Run করুন।
4. প্রথমবার Spreadsheet access permission চাইলে অনুমতি দিন।
5. Google Sheet-এ `Students`, `Teachers`, `Applications`, `ActivityLog`, `Notices` ট্যাব তৈরি হয়েছে কি না দেখুন।
6. Web App-এর code বদলালে Deploy → Manage deployments → Edit → New version → Deploy করুন।

## গুরুত্বপূর্ণ নিরাপত্তা

এই প্রাথমিক স্ক্রিপ্ট শুধু ট্যাব ও Header তৈরি করে এবং health-check দেয়। এটি এখনো আবেদন/ActivityLog-এ ডেটা লেখে না। ডেটা লেখার আগে Firebase ID token server-side যাচাই, role/status authorization, input validation এবং abuse protection যোগ করতে হবে। Password বা Firebase ID token কখনো Spreadsheet-এ সংরক্ষণ করবেন না।

GitHub-এ এই source রাখা মানেই Apps Script project স্বয়ংক্রিয়ভাবে আপডেট হয় না; কোড Apps Script editor-এ বসিয়ে deploy করতে হবে।
