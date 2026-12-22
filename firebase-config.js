// Firebase web configuration for Sanatan Trust App.
// Firebase web API keys identify the project; authorization is enforced by Firebase Auth and backend rules.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, GoogleAuthProvider } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFunctions } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-functions.js";

const firebaseConfig = {
  apiKey: "AIzaSyCk1urODMerKXUCIA6DBa7pftviFbWiMck",
  authDomain: "sanatan-trust-app.firebaseapp.com",
  projectId: "sanatan-trust-app",
  storageBucket: "sanatan-trust-app.firebasestorage.app",
  messagingSenderId: "689279026599",
  appId: "1:689279026599:web:12184544f700fcd257a282",
  measurementId: "G-6WSEQCJBWX"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
export const functions = getFunctions(app);
