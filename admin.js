/*
 * Central Admin is intentionally held behind a setup notice.
 * The previous UI called Firebase Callable Cloud Functions, which cannot be
 * deployed on the project's current Spark plan. Do not imply admin access
 * works until a server-side authenticated backend is deployed and tested.
 * Legacy member application and Digital ID workflows are not touched here.
 */
const message = document.querySelector("#message");
const login = document.querySelector("#login");
const logout = document.querySelector("#logout");
const activate = document.querySelector("#activate");
const management = document.querySelector("#management");
const status = document.querySelector("#account-status");

if (login) login.hidden = true;
if (logout) logout.hidden = true;
if (activate) activate.hidden = true;
if (management) management.hidden = true;

if (status) {
  status.textContent = "Central Admin Panel এখনো নিরাপদভাবে চালুর জন্য প্রস্তুত নয়।";
}
if (message) {
  message.textContent =
    "কারণ: বর্তমান Admin UI Firebase Cloud Functions-এর ওপর নির্ভরশীল, কিন্তু প্রকল্পটি Spark ফ্রি প্ল্যানে আছে। নিরাপদ বিকল্প backend, Firebase ID token verification এবং server-side permission check তৈরি ও পরীক্ষা না হওয়া পর্যন্ত Admin login বন্ধ রাখা হয়েছে।";
  message.setAttribute("role", "alert");
}
