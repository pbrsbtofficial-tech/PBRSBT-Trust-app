import { auth, googleProvider } from "./firebase-config.js";
import { CENTRAL_ADMIN_API_URL } from "./central-admin-config.js";
import {
  signInWithPopup, signInWithEmailAndPassword, EmailAuthProvider, linkWithCredential, updatePassword,
  signOut
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

const $ = id => document.getElementById(id);
const message = $("auth-message");
let currentUser = null;
let verifiedMobile = "";

function say(text, error = false) {
  message.textContent = text;
  message.className = error ? "auth-message error" : "auth-message";
}
function setBusy(button, busy, label) {
  button.disabled = busy;
  if (label) button.textContent = label;
}
async function api(action, args) {
  if (!CENTRAL_ADMIN_API_URL) throw new Error("Central Admin API সংযুক্ত নেই।");
  const response = await fetch(CENTRAL_ADMIN_API_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, args })
  });
  const payload = await response.json();
  if (!response.ok || !payload.ok) throw new Error(payload.message || "সার্ভার অনুরোধ ব্যর্থ হয়েছে।");
  return payload.data;
}
async function checkApproval(user) {
  const token = await user.getIdToken(true);
  return api("getMemberAccessStatus", [token]);
}

$("google-login").addEventListener("click", async () => {
  const button = $("google-login");
  setBusy(button, true, "Google account যাচাই হচ্ছে…");
  try {
    const credential = await signInWithPopup(auth, googleProvider);
    currentUser = credential.user;
    if (!currentUser.emailVerified) throw new Error("Google account-এর Email verification পাওয়া যায়নি।");
    const access = await checkApproval(currentUser);
    if (access && access.approved) {
      location.replace("member-home.html");
      return;
    }
    $("mobile-step").hidden = false;
    $("password-step").hidden = true;
    $("logout").hidden = false;
    say("Google Login সফল। এখন Member Sheet-এ থাকা Mobile Number দিন।");
    $("member-mobile").focus();
  } catch (error) {
    say(error.message || "Google Login সম্পন্ন হয়নি।", true);
  } finally {
    setBusy(button, false, "Google দিয়ে Login / Continue");
  }
});

$("verify-mobile").addEventListener("click", async () => {
  const button = $("verify-mobile");
  const mobile = $("member-mobile").value.trim();
  if (!currentUser) return say("আগে Google দিয়ে Login করুন।", true);
  if (mobile.replace(/\D/g, "").length < 10) return say("সঠিক ১০ সংখ্যার Mobile Number দিন।", true);
  setBusy(button, true, "Member Sheet-এ যাচাই হচ্ছে…");
  try {
    // The server validates a unique Sheet match and creates/reuses the pending request.
    const token = await currentUser.getIdToken(true);
    const result = await api("requestMemberApproval", [token, mobile]);
    if (!result || result.status !== "PENDING") throw new Error("Approval Request তৈরি হয়নি।");
    verifiedMobile = mobile;
    const hasPassword = currentUser.providerData.some(p => p.providerId === "password");
    $("password-step").hidden = hasPassword;
    if (hasPassword) {
      say("Mobile Number মিলে গেছে। আপনার Password আগে থেকেই যুক্ত আছে। আবেদন Admin-এর অনুমোদনের অপেক্ষায় আছে; অনুমোদনের আগে Member Card বা Photo দেখা যাবে না।");
    } else {
      say("Mobile Number মিলে গেছে। এখন Password তৈরি করুন। Admin অনুমোদনের আগে Member Card বা Photo দেখা যাবে না।");
      $("new-password").focus();
    }
  } catch (error) {
    say(error.message || "Mobile Number যাচাই করা যায়নি।", true);
  } finally {
    setBusy(button, false, "নম্বর যাচাই করুন");
  }
});

$("create-password").addEventListener("click", async () => {
  const button = $("create-password");
  const password = $("new-password").value;
  if (!currentUser || !verifiedMobile) return say("আগে Google Login করে Mobile Number যাচাই করুন।", true);
  if (password.length < 8) return say("Password কমপক্ষে ৮ অক্ষরের হতে হবে।", true);
  if (password !== $("confirm-password").value) return say("দুটি Password এক হয়নি।", true);
  setBusy(button, true, "Password সংরক্ষণ হচ্ছে…");
  try {
    const passwordProvider = currentUser.providerData.some(p => p.providerId === "password");
    const credential = EmailAuthProvider.credential(currentUser.email, password);
    if (passwordProvider) {
      await updatePassword(currentUser, password);
    } else {
      await linkWithCredential(currentUser, credential);
    }
    say("Password তৈরি হয়েছে এবং আপনার আবেদন Admin-এর কাছে Pending অবস্থায় আছে। Admin অনুমোদন করলে Member Card ও পরিষেবা চালু হবে। পরেরবার Google অথবা Email ও Password দিয়ে Login করতে পারবেন।");
    $("password-step").hidden = true;
    $("mobile-step").hidden = true;
  } catch (error) {
    const friendly = {
      "auth/credential-already-in-use": "এই Email/Password অন্য Firebase account-এর সঙ্গে যুক্ত আছে। Admin-এর সাহায্য নিন।",
      "auth/provider-already-linked": "এই Google account-এ Password Login আগে থেকেই যুক্ত আছে।",
      "auth/weak-password": "আরও শক্তিশালী Password দিন (কমপক্ষে ৮ অক্ষর)।",
      "auth/requires-recent-login": "নিরাপত্তার জন্য Logout করে আবার Google Login করুন, তারপর Password তৈরি করুন।"
    };
    say(friendly[error.code] || error.message || "Password তৈরি করা যায়নি।", true);
  } finally {
    setBusy(button, false, "Password তৈরি করে Approval Request পাঠান");
  }
});


$("password-login").addEventListener("click", async () => {
  const button = $("password-login");
  const email = $("member-email").value.trim();
  const password = $("member-login-password").value;
  if (!email || !password) return say("Email ও Password লিখুন।", true);
  setBusy(button, true, "Login হচ্ছে…");
  try {
    const credential = await signInWithEmailAndPassword(auth, email, password);
    currentUser = credential.user;
    const access = await checkApproval(currentUser);
    if (access && access.approved) {
      location.replace("member-home.html");
      return;
    }
    $("mobile-step").hidden = false;
    $("password-step").hidden = true;
    $("logout").hidden = false;
    say("Login সফল, তবে Admin Approval এখনো Pending। Mobile Number দিয়ে আপনার আবেদন যাচাই করুন।");
    $("member-mobile").focus();
  } catch (error) {
    const text = error.code === "auth/invalid-credential" ? "Email বা Password সঠিক নয়।" : (error.message || "Login সম্পন্ন হয়নি।");
    say(text, true);
  } finally {
    setBusy(button, false, "Email + Password দিয়ে Login");
  }
});

$("logout").addEventListener("click", async () => {
  try {
    await signOut(auth);
    currentUser = null;
    verifiedMobile = "";
    $("mobile-step").hidden = true;
    $("password-step").hidden = true;
    $("logout").hidden = true;
    say("Logout হয়েছে।");
  } catch (error) {
    say(error.message || "Logout করা যায়নি।", true);
  }
});
