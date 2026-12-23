/*
 * Central Admin login/dashboard shell.
 * Google sign-in is real Firebase Authentication. The email allowlist check
 * below only controls what this page displays; it is NOT authorization.
 * Do not add privileged data/actions until the Apps Script backend verifies
 * the Firebase ID token and checks the role on every request.
 * Legacy Member Application and Digital ID projects remain untouched.
 */
import { auth, googleProvider } from "./firebase-config.js";
import {
  signInWithPopup,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

const PRIMARY_ADMIN_EMAILS = new Set([
  "pbrsbtofficial@gmail.com",
  "sanjoyartofliving@gmail.com"
]);

const loginButton = document.querySelector("#login");
const logoutButton = document.querySelector("#logout");
const accountStatus = document.querySelector("#account-status");
const message = document.querySelector("#message");
const dashboard = document.querySelector("#dashboard");
const roleLabel = document.querySelector("#role-label");

function showMessage(text, isError = false) {
  message.textContent = text;
  message.style.color = isError ? "#a12622" : "";
}

loginButton.addEventListener("click", async () => {
  loginButton.disabled = true;
  showMessage("Google দিয়ে লগইন হচ্ছে…");
  try {
    await signInWithPopup(auth, googleProvider);
    showMessage("Google Authentication সফল হয়েছে। এখন Admin access-এর server-side যাচাই প্রয়োজন।");
  } catch (error) {
    console.error("Central Admin sign-in failed", error);
    const messages = {
      "auth/popup-closed-by-user": "Google লগইন উইন্ডো বন্ধ করা হয়েছে।",
      "auth/popup-blocked": "Browser popup বন্ধ করেছে। Popup অনুমতি দিয়ে আবার চেষ্টা করুন।",
      "auth/unauthorized-domain": "এই domain Firebase Authentication-এর Authorized domains-এ যোগ করা নেই।"
    };
    showMessage(messages[error.code] || error.message || "লগইন সম্পন্ন হয়নি।", true);
  } finally {
    loginButton.disabled = false;
  }
});

logoutButton.addEventListener("click", async () => {
  logoutButton.disabled = true;
  try {
    await signOut(auth);
    showMessage("সফলভাবে লগআউট হয়েছে।");
  } catch (error) {
    showMessage(error.message || "লগআউট করা যায়নি।", true);
  } finally {
    logoutButton.disabled = false;
  }
});

onAuthStateChanged(auth, async (user) => {
  dashboard.classList.add("admin-hidden");
  logoutButton.classList.add("admin-hidden");
  loginButton.classList.remove("admin-hidden");

  if (!user) {
    accountStatus.textContent = "এখন কোনো Google account লগইন করা নেই।";
    roleLabel.textContent = "Role যাচাই বাকি";
    return;
  }

  const email = String(user.email || "").trim().toLowerCase();
  accountStatus.textContent = "লগইন করা আছে: " + (email || "Google account");
  loginButton.classList.add("admin-hidden");
  logoutButton.classList.remove("admin-hidden");

  if (PRIMARY_ADMIN_EMAILS.has(email) && user.emailVerified) {
    roleLabel.textContent = "Primary Admin email — server verification pending";
    dashboard.classList.remove("admin-hidden");
    showMessage("আপনার email Primary Admin allowlist-এ আছে। তবে server-side token ও role যাচাই সম্পন্ন না হওয়া পর্যন্ত privileged control চালু নয়।");
  } else {
    roleLabel.textContent = "Admin access অনুমোদিত নয়";
    showMessage("এই account-এর email Primary Admin allowlist-এ নেই, অথবা email verified নয়। Dashboard access দেওয়া হয়নি।", true);
  }

  // Obtain a token only to confirm the Firebase session is available.
  // It is deliberately not sent to an unverified or non-deployed endpoint.
  try {
    await user.getIdToken();
  } catch (error) {
    console.error("Could not refresh Firebase ID token", error);
    showMessage("Firebase session token যাচাই করা যায়নি। আবার লগইন করুন।", true);
    dashboard.classList.add("admin-hidden");
  }
});
