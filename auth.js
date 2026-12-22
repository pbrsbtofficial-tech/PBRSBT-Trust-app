import { auth, googleProvider, functions } from "./firebase-config.js";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { httpsCallable } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-functions.js";

const form = document.querySelector("#auth-form");
const message = document.querySelector("#auth-message");
const modeTitle = document.querySelector("#mode-title");
const nameField = document.querySelector("#full-name");
const roleField = document.querySelector("#user-role");
const submitButton = document.querySelector("#submit-auth");
const registerProfile = httpsCallable(functions, "registerProfile");
let mode = "login";

function showMessage(text, isError = false) {
  message.textContent = text;
  message.className = isError ? "auth-message error" : "auth-message";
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
      await registerProfile({
        fullName: nameField.value.trim(),
        role: roleField.value
      });
      showMessage("অ্যাকাউন্ট তৈরি হয়েছে। আপনার প্রোফাইল অ্যাডমিন অনুমোদনের অপেক্ষায় আছে।");
    } else {
      await signInWithEmailAndPassword(auth, email, password);
      showMessage("সফলভাবে লগইন হয়েছে।");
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
    // First-time Google users are recorded by the backend. Existing users may already have a profile.
    try {
      await registerProfile({
        fullName: credential.user.displayName || "",
        role: roleField.value
      });
    } catch (error) {
      // A duplicate/profile-exists response should not block sign-in; other backend errors are shown.
      if (!String(error.message || "").toLowerCase().includes("already")) throw error;
    }
    showMessage("Google দিয়ে সফলভাবে লগইন হয়েছে।");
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
