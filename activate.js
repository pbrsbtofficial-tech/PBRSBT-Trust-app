import { auth } from "./firebase-config.js";
import { createUserWithEmailAndPassword,signInWithEmailAndPassword,sendEmailVerification,signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { CENTRAL_ADMIN_API_URL } from "./central-admin-config.js";
const form=document.getElementById("activation-form"),message=document.getElementById("activation-message"),button=document.getElementById("activate-submit");
function say(t,err=false){message.textContent=t;message.style.color=err?"#a12622":"";}
async function api(action,args){
 if(!CENTRAL_ADMIN_API_URL)throw new Error("Activation service এখনো deploy হয়নি। Admin-কে জানান; এখন Code ব্যবহার করবেন না।");
 const response=await fetch(CENTRAL_ADMIN_API_URL,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,args})});
 const payload=await response.json();if(!response.ok||!payload.ok)throw new Error(payload.message||"অনুরোধ ব্যর্থ হয়েছে।");return payload.data;
}
form.addEventListener("submit",async(e)=>{
 e.preventDefault();button.disabled=true;say("Activation Code যাচাই হচ্ছে…");
 const mobile=document.getElementById("mobile").value.trim(),code=document.getElementById("code").value.trim();
 const email=document.getElementById("email").value.trim(),password=document.getElementById("password").value;
 try{
  let ticket=sessionStorage.getItem("pbrsbt_activation_ticket");
  if(!ticket){const verified=await api("verifyMemberActivationCode",[mobile,code]);ticket=verified.activationTicket;sessionStorage.setItem("pbrsbt_activation_ticket",ticket);}
  let user;
  try{user=(await createUserWithEmailAndPassword(auth,email,password)).user;}
  catch(err){if(err.code!=="auth/email-already-in-use")throw err;user=(await signInWithEmailAndPassword(auth,email,password)).user;}
  if(!user.emailVerified){
   await sendEmailVerification(user);
   say("অ্যাকাউন্ট তৈরি/লগইন হয়েছে। আপনার ইমেইলে verification link পাঠানো হয়েছে। ইমেইল যাচাই করে এই পেজে ফিরে এসে আবার Submit করুন। Ticket-এর মেয়াদ ২৪ ঘণ্টা।");
   button.disabled=false;return;
  }
  const token=await user.getIdToken(true);
  const result=await api("completeMemberActivation",[token,ticket]);
  sessionStorage.removeItem("pbrsbt_activation_ticket");
  say(result.success?"সদস্য অ্যাকাউন্ট সক্রিয় হয়েছে। এখন লগইন করুন।":"Activation সম্পন্ন হয়নি।");
  await signOut(auth);
 }catch(err){say(err.message||"Activation সম্পন্ন হয়নি।",true);}
 finally{button.disabled=false;}
});
