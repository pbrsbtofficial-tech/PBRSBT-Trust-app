import { auth, googleProvider } from "./firebase-config.js";
import { CENTRAL_ADMIN_API_URL } from "./central-admin-config.js";
import { createUserWithEmailAndPassword,signInWithEmailAndPassword,signInWithPopup,sendEmailVerification,signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
const $=id=>document.getElementById(id),form=$("auth-form"),message=$("auth-message"),submit=$("submit-auth");
let mode="login";
function say(t,err=false){message.textContent=t;message.className=err?"auth-message error":"auth-message";}
function setMode(m){mode=m;$("mode-title").textContent=m==="register"?"নতুন অ্যাকাউন্ট তৈরি করুন":"সদস্য লগইন";$("full-name").hidden=m!=="register";$("full-name").required=m==="register";$("password").autocomplete=m==="register"?"new-password":"current-password";submit.textContent=m==="register"?"অ্যাকাউন্ট তৈরি করুন":"লগইন ও Approval Request";}
$("switch-mode").addEventListener("click",()=>setMode(mode==="login"?"register":"login"));
async function requestApproval(user,mobile){
 if(!user.emailVerified) { await sendEmailVerification(user); say("আপনার Email-এ verification link পাঠানো হয়েছে। Email verify করে আবার Login করুন।"); return false; }
 if(!CENTRAL_ADMIN_API_URL) throw new Error("Central Admin API এখনো deploy ও সংযুক্ত হয়নি। Admin approval request পাঠানো যাচ্ছে না।");
 const token=await user.getIdToken(true);
 const response=await fetch(CENTRAL_ADMIN_API_URL,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"requestMemberApproval",args:[token,mobile]})});
 const data=await response.json();if(!response.ok||!data.ok)throw new Error(data.message||"Approval request ব্যর্থ হয়েছে।");
 say("আপনার আবেদন Admin-এর কাছে পাঠানো হয়েছে। Admin অনুমোদন না করা পর্যন্ত অ্যাপের সেবা বন্ধ থাকবে।");return true;
}
form.addEventListener("submit",async e=>{
 e.preventDefault();submit.disabled=true;say("অনুগ্রহ করে অপেক্ষা করুন…");
 const email=$("email").value.trim(),password=$("password").value,mobile=$("member-mobile").value.trim();
 try{
  if(mode==="register"){
   const cred=await createUserWithEmailAndPassword(auth,email,password);
   await sendEmailVerification(cred.user);
   say("অ্যাকাউন্ট তৈরি হয়েছে। Email verification link পাঠানো হয়েছে। Verify করে আবার Login করুন।");
   setMode("login");
  }else{
   const cred=await signInWithEmailAndPassword(auth,email,password);
   const done=await requestApproval(cred.user,mobile);
   if(done) location.replace("member-home.html");
  }
 }catch(err){const map={"auth/email-already-in-use":"এই Email-এ অ্যাকাউন্ট আগে থেকেই আছে।","auth/invalid-email":"সঠিক Email লিখুন।","auth/weak-password":"Password কমপক্ষে ৬ অক্ষরের হতে হবে।","auth/invalid-credential":"Email বা Password সঠিক নয়।"};say(map[err.code]||err.message||"কাজটি সম্পন্ন হয়নি।",true);}
 finally{submit.disabled=false;}
});
$("google-login").addEventListener("click",async()=>{
 const b=$("google-login");b.disabled=true;
 try{const c=await signInWithPopup(auth,googleProvider);const done=await requestApproval(c.user,$("member-mobile").value.trim());if(done)location.replace("member-home.html");}
 catch(e){say(e.message||"Google login ব্যর্থ হয়েছে।",true);}finally{b.disabled=false;}
});
$("logout").addEventListener("click",async()=>{await signOut(auth);say("লগআউট হয়েছে।");});
auth.onAuthStateChanged(user=>{$("session-status").textContent=user?"লগইন: "+(user.email||"Google account"):"এখন কোনো ব্যবহারকারী লগইন করা নেই।";$("logout").hidden=!user;});
