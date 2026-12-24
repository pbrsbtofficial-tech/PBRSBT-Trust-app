import { auth } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { CENTRAL_ADMIN_API_URL } from "./central-admin-config.js";
const form=document.querySelector("#grievance-form"),button=document.querySelector("#submit-grievance"),statusNode=document.querySelector("#grievance-status");
let currentUser=null;
onAuthStateChanged(auth,user=>{currentUser=user;if(!user)location.replace("index.html");});
form.addEventListener("submit",async event=>{
 event.preventDefault();if(!currentUser){statusNode.textContent="প্রথমে সদস্য অ্যাকাউন্টে লগইন করুন।";return;}
 if(!form.reportValidity())return;
 button.disabled=true;statusNode.textContent="আপনার অভিযোগ নিরাপদে জমা দেওয়া হচ্ছে…";
 try{
  if(!CENTRAL_ADMIN_API_URL)throw new Error("অভিযোগ সার্ভার এখনো সংযুক্ত হয়নি।");
  const token=await currentUser.getIdToken();
  const data={category:document.querySelector("#category").value,subject:document.querySelector("#subject").value.trim(),details:document.querySelector("#details").value.trim(),incidentDate:document.querySelector("#incident-date").value,location:document.querySelector("#location").value.trim(),against:document.querySelector("#against").value.trim(),requestedAction:document.querySelector("#requested-action").value.trim(),evidenceUrl:document.querySelector("#evidence-url").value.trim(),contactPreference:document.querySelector("#contact").value.trim()};
  const response=await fetch(CENTRAL_ADMIN_API_URL,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"submitGrievance",args:[token,data]})});
  const payload=await response.json();if(!response.ok||!payload.ok)throw new Error(payload.message||"অভিযোগ জমা দেওয়া যায়নি।");
  statusNode.textContent="আপনার অভিযোগ জমা হয়েছে। রেফারেন্স নম্বর: "+payload.data.reference+"। নম্বরটি সংরক্ষণ করুন।";
  form.reset();
 }catch(error){statusNode.textContent=error.message||"অভিযোগ জমা দেওয়া যায়নি।";}
 finally{button.disabled=false;}
});