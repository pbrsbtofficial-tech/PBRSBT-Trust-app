import { auth, googleProvider } from "./firebase-config.js";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  getAdditionalUserInfo,
  signOut
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

// Google Apps Script Web App endpoint.
// The server verifies the Firebase ID token before writing profile data.
const SHEETS_BACKEND_URL = "https://script.google.com/macros/s/AKfycbx6nofSSoIOa9_w5kE2pwIwREoOgFxvrJHtJ1VRyOgc4dUkgwOrjhcthWS2-BDCfjbQ/exec";

const form = document.querySelector("#auth-form");
const message = document.querySelector("#auth-message");
const modeTitle = document.querySelector("#mode-title");
const nameField = document.querySelector("#full-name");
const roleField = document.querySelector("#user-role");
const submitButton = document.querySelector("#submit-auth");
let mode = "login";

function showMessage(text, isError = false) {
  message.textContent = text;
  message.className = isError ? "auth-message error" : "auth-message";
}

async function sendProfileToSheet(user, fullName) {
  const idToken = await user.getIdToken();
  // Apps Script ContentService does not provide browser CORS headers.
  // no-cors + text/plain sends the request without a preflight; the response
  // is opaque, so the UI must not claim that the Sheet write was confirmed.
  await fetch(SHEETS_BACKEND_URL, {
    method: "POST",
    mode: "no-cors",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ idToken, fullName })
  });
}

function setMode(nextMode) {
  mode = nextMode;
  const registering = mode === "register";
  modeTitle.textContent = registering ? "নতুন অ্যাকাউন্ট তৈরি করুন" : "লগইন করুন";
  nameField.hidden = !registering;
  nameField.required = registering;
  submitButton.textContent = registering ? "রেজিস্ট্রেশন করুন" : "লগইন";
  document.querySelector("#switch-mode").textContent = registering
    ? "আগে অ্যাকাউন্ট আছে? লগইন করুন"
    : "নতুন সদস্য? অ্যাকাউন্ট তৈরি করুন";
  showMessage("");
}

document.querySelector("#switch-mode").addEventListener("click", () => {
  setMode(mode === "login" ? "register" : "login");
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  submitButton.disabled = true;
  showMessage("অনুগ্রহ করে অপেক্ষা করুন…");
  const email = document.querySelector("#email").value.trim();
  const password = document.querySelector("#password").value;

  try {
    if (mode === "register") {
      const credential = await createUserWithEmailAndPassword(auth, email, password);
      const fullName = nameField.value.trim();
      await sendProfileToSheet(credential.user, fullName);
      showMessage("Firebase অ্যাকাউন্ট তৈরি হয়েছে। Sheet-এ অনুরোধ পাঠানো হয়েছে; Users ট্যাবে নতুন সারি এসেছে কি না যাচাই করুন।");
    } else {
      await signInWithEmailAndPassword(auth, email, password);
      showMessage("সফলভাবে লগইন হয়েছে। সদস্য হোম পেজে নিয়ে যাওয়া হচ্ছে…");
      location.replace("member-home.html");
    }
  } catch (error) {
    console.error(error);
    const messages = {
      "auth/email-already-in-use": "এই ইমেইল দিয়ে আগে অ্যাকাউন্ট খোলা হয়েছে।",
      "auth/invalid-email": "সঠিক ইমেইল ঠিকানা লিখুন।",
      "auth/weak-password": "পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।",
      "auth/invalid-credential": "ইমেইল বা পাসওয়ার্ড সঠিক নয়।",
      "auth/popup-closed-by-user": "Google লগইন বন্ধ করা হয়েছে।"
    };
    showMessage(messages[error.code] || error.message || "দুঃখিত, কাজটি সম্পন্ন হয়নি।", true);
  } finally {
    submitButton.disabled = false;
  }
});

document.querySelector("#google-login").addEventListener("click", async () => {
  const button = document.querySelector("#google-login");
  button.disabled = true;
  showMessage("Google দিয়ে লগইন হচ্ছে…");
  try {
    const credential = await signInWithPopup(auth, googleProvider);
    const details = getAdditionalUserInfo(credential);
    if (details?.isNewUser) {
      const fullName = credential.user.displayName ||
        credential.user.email?.split("@")[0] || "নতুন সদস্য";
      await sendProfileToSheet(credential.user, fullName);
      showMessage("Google অ্যাকাউন্ট তৈরি হয়েছে। Sheet-এ অনুরোধ পাঠানো হয়েছে; Users ট্যাবে নতুন সারি এসেছে কি না যাচাই করুন।");
    } else {
      showMessage("Google দিয়ে সফলভাবে লগইন হয়েছে। সদস্য হোম পেজে নিয়ে যাওয়া হচ্ছে…");
      location.replace("member-home.html");
    }
  } catch (error) {
    console.error(error);
    showMessage(error.message || "Google লগইন সম্পন্ন হয়নি।", true);
  } finally {
    button.disabled = false;
  }
});

document.querySelector("#logout").addEventListener("click", async () => {
  try {
    await signOut(auth);
    showMessage("লগআউট হয়েছে।");
  } catch (error) {
    showMessage(error.message, true);
  }
});

auth.onAuthStateChanged((user) => {
  document.querySelector("#session-status").textContent = user
    ? `লগইন করা আছে: ${user.email || user.displayName || "Google user"}`
    : "এখন কোনো ব্যবহারকারী লগইন করা নেই।";
  document.querySelector("#logout").hidden = !user;
});
