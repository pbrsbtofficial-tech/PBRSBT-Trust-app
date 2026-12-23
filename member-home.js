import { auth } from "./firebase-config.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { CENTRAL_ADMIN_API_URL } from "./central-admin-config.js";
const nameNode=document.querySelector("#welcome-name"),emailNode=document.querySelector("#member-email");
const logoutButton=document.querySelector("#logout"),services=document.querySelector("#services-grid"),notice=document.querySelector("#access-notice");
async function checkApproval(user){
 if(!CENTRAL_ADMIN_API_URL)throw new Error("সদস্য অনুমোদন সার্ভার এখনো সংযুক্ত হয়নি।");
 const token=await user.getIdToken();
 const response=await fetch(CENTRAL_ADMIN_API_URL,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"getMemberAccessStatus",args:[token]})});
 const payload=await response.json();if(!response.ok||!payload.ok)throw new Error(payload.message||"অনুমোদন যাচাই করা যায়নি।");
 return payload.data||{approved:false};
}
onAuthStateChanged(auth,async(user)=>{
 services.hidden=true;
 if(!user){location.replace("index.html");return;}
 nameNode.textContent="স্বাগতম, "+(user.displayName||"সদস্য");
 emailNode.textContent=user.email||"সদস্য অ্যাকাউন্ট";
 try{
  const access=await checkApproval(user);
  if(!access.approved){notice.textContent="আপনার Approval Request Admin-এর পর্যালোচনায় আছে। অনুমোদনের পর সদস্য পরিষেবা চালু হবে।";return;}
  const photo=document.querySelector("#member-photo");if(photo&&access.photo){photo.src=access.photo;photo.hidden=false;}
  services.hidden=false;notice.textContent="আপনার সদস্য অ্যাকাউন্ট Admin দ্বারা অনুমোদিত হয়েছে।";
 }catch(error){notice.textContent=error.message+" নিরাপত্তার জন্য সদস্য পরিষেবা দেখানো হচ্ছে না।";notice.insertAdjacentHTML("beforeend",' <a href="activate.html">Activation পেজ</a>');}
});
logoutButton.addEventListener("click",async()=>{logoutButton.disabled=true;try{await signOut(auth);location.replace("index.html");}catch(error){emailNode.textContent="লগআউট করা যায়নি: "+(error.message||"আবার চেষ্টা করুন");logoutButton.disabled=false;}});
