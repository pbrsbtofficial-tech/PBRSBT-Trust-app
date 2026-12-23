import { auth, googleProvider, functions } from "./firebase-config.js";
import { onAuthStateChanged, signInWithPopup, signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { httpsCallable } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-functions.js";

const $ = (selector) => document.querySelector(selector);
const message = (text, error = false) => { $("#message").textContent = text; $("#message").style.color = error ? "#a21e1e" : "#245b31"; };
const call = (name, data = {}) => httpsCallable(functions, name)(data);
let isPrimaryAdmin = false;

$("#login").addEventListener("click", async () => {
  try { await signInWithPopup(auth, googleProvider); }
  catch (error) { message(error.message || "লগইন করা যায়নি।", true); }
});
$("#logout").addEventListener("click", () => signOut(auth).catch(error => message(error.message, true)));

$("#activate").addEventListener("click", async () => {
  $("#activate").disabled = true;
  try {
    await call("syncMyAdminAccess");
    await auth.currentUser.getIdToken(true);
    message("Primary Admin access সক্রিয় হয়েছে।");
    await refreshAdmin();
  } catch (error) { message(error.message || "Admin access সক্রিয় হয়নি।", true); }
  finally { $("#activate").disabled = false; }
});

async function refreshAdmin() {
  const user = auth.currentUser;
  if (!user) return;
  const token = await user.getIdTokenResult(true);
  isPrimaryAdmin = token.claims.role === "admin" && token.claims.adminLevel === "primary";
  $("#account-status").textContent = "লগইন: " + (user.email || "");
  $("#activate").hidden = isPrimaryAdmin;
  $("#management").hidden = !isPrimaryAdmin;
  if (isPrimaryAdmin) await loadSubAdmins();
  else message("এই অ্যাকাউন্ট Primary Admin নয়। নির্ধারিত verified ইমেইল দিয়ে প্রবেশ করুন।", true);
}

async function loadSubAdmins() {
  $("#subadmin-list").textContent = "তালিকা লোড হচ্ছে…";
  try {
    const result = await call("adminListSubAdmins");
    const users = result.data.subAdmins || [];
    const list = $("#subadmin-list");
    list.replaceChildren();
    if (!users.length) { list.textContent = "এখনো কোনো Sub-Admin নেই।"; return; }
    users.forEach(user => {
      const row = document.createElement("div");
      row.className = "subadmin-row";
      const title = document.createElement("strong");
      title.textContent = user.email + (user.disabled ? " (বন্ধ)" : "");
      const detail = document.createElement("p");
      detail.textContent = (user.permissions || []).join(", ");
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Access বাতিল করুন";
      remove.addEventListener("click", async () => {
        remove.disabled = true;
        try { await call("adminRemoveSubAdmin", { uid: user.uid }); message("Sub-Admin access বাতিল হয়েছে।"); await loadSubAdmins(); }
        catch (error) { message(error.message || "Access বাতিল হয়নি।", true); remove.disabled = false; }
      });
      row.append(title, detail, remove);
      list.append(row);
    });
  } catch (error) { $("#subadmin-list").textContent = error.message || "তালিকা আনা যায়নি।"; }
}

$("#save-subadmin").addEventListener("click", async () => {
  const email = $("#sub-email").value.trim();
  const permissions = [...document.querySelectorAll(".permission-list input:checked")].map(input => input.value);
  if (!email || !permissions.length) { message("ইমেইল লিখুন এবং অন্তত একটি অনুমতি বেছে নিন।", true); return; }
  const button = $("#save-subadmin");
  button.disabled = true;
  try {
    await call("adminSetSubAdmin", { email, permissions });
    message("Sub-Admin access সংরক্ষণ হয়েছে।");
    $("#sub-email").value = "";
    document.querySelectorAll(".permission-list input").forEach(input => { input.checked = false; });
    await loadSubAdmins();
  } catch (error) { message(error.message || "Sub-Admin সংরক্ষণ হয়নি।", true); }
  finally { button.disabled = false; }
});

onAuthStateChanged(auth, async user => {
  $("#login").hidden = !!user;
  $("#logout").hidden = !user;
  $("#activate").hidden = true;
  $("#management").hidden = true;
  if (!user) {
    isPrimaryAdmin = false;
    $("#account-status").textContent = "প্রথমে নির্ধারিত Admin Google account দিয়ে লগইন করুন।";
    $("#subadmin-list").textContent = "";
    return;
  }
  try { await refreshAdmin(); }
  catch (error) { message(error.message || "অ্যাকাউন্ট যাচাই করা যায়নি।", true); }
});
