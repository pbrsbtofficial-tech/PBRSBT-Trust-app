import { auth } from "./firebase-config.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { CENTRAL_ADMIN_API_URL } from "./central-admin-config.js";

const nameNode=document.querySelector("#welcome-name");
const emailNode=document.querySelector("#member-email");
const profileCard=document.querySelector("#member-profile-card");
const logoutButton=document.querySelector("#logout");
const services=document.querySelector("#services-grid");
const notice=document.querySelector("#access-notice");
const idCardUrl="AKfycbxUIgCpt6AFSwoX7bqWfac1WnN-qFbyV7FdoU3_dJvxA8XB-HsIU6qzV0Vr6qD38ZYv";

function setPublicVisitorView(){
  services.hidden=false;
  if(profileCard) profileCard.hidden=true;
  if(logoutButton) logoutButton.hidden=true;
  // Digital ID and Governance are member-only sections.
  document.querySelectorAll('a[href*="'+idCardUrl+'"],a[href*="governance"],[data-access="governance"],.governance-only').forEach(node=>node.hidden=true);
}
async function checkApproval(user){
  if(!CENTRAL_ADMIN_API_URL) throw new Error("সদস্য অনুমোদন সার্ভার এখনো সংযুক্ত হয়নি।");
  const token=await user.getIdToken();
  const response=await fetch(CENTRAL_ADMIN_API_URL,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"getMemberAccessStatus",args:[token]})});
  const payload=await response.json();
  if(!response.ok||!payload.ok) throw new Error(payload.message||"অনুমোদন যাচাই করা যায়নি।");
  return payload.data||{approved:false};
}
async function loadAnnouncements(user){
  try{
    const token=await user.getIdToken();
    const response=await fetch(CENTRAL_ADMIN_API_URL,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"getActiveAnnouncements",args:[token]})});
    const payload=await response.json();
    if(response.ok&&payload.ok&&Array.isArray(payload.data)){
      const dismissed=JSON.parse(localStorage.getItem("pbrsbt-dismissed-announcements")||"[]");
      const fresh=payload.data.filter(item=>!dismissed.includes(item.id));
      if(fresh.length){
        const host=document.querySelector("#announcement-items");host.replaceChildren();
        fresh.forEach(item=>{const article=document.createElement("article");article.className="notice-item";const title=document.createElement("h3");title.textContent=item.title;const body=document.createElement("p");body.textContent=item.body;article.append(title,body);host.appendChild(article);});
        const modal=document.querySelector("#announcement-modal");modal.classList.add("open");
        document.querySelector("#announcement-close").onclick=()=>{localStorage.setItem("pbrsbt-dismissed-announcements",JSON.stringify([...new Set([...dismissed,...fresh.map(x=>x.id)])]));modal.classList.remove("open");};
      }
    }
  }catch(error){console.warn("Announcement fetch unavailable",error);}
}
onAuthStateChanged(auth,async user=>{
  if(!user){
    setPublicVisitorView();
    notice.textContent="আপনি সাধারণ দর্শনার্থী হিসেবে প্রবেশ করেছেন। ট্রাস্টের তথ্য ও আবেদনপত্র ব্যবহার করতে পারবেন। ডিজিটাল সদস্য পরিচয়পত্র ও Governance শুধু অনুমোদিত সদস্যদের জন্য।";
    return;
  }
  services.hidden=true;
  if(logoutButton) logoutButton.hidden=false;
  nameNode.textContent="স্বাগতম, "+(user.displayName||"সদস্য");
  emailNode.textContent=user.email||"সদস্য অ্যাকাউন্ট";
  try{
    const access=await checkApproval(user);
    if(!access.approved){
      setPublicVisitorView();
      notice.textContent="আপনার সদস্যপদ এখনো সক্রিয় নয়। তবে সাধারণ দর্শনার্থী হিসেবে ট্রাস্টের তথ্য ও আবেদনপত্র দেখতে পারবেন। সদস্য ID Card-এর জন্য সদস্যপদ যাচাই প্রয়োজন।";
      return;
    }
    if(profileCard) profileCard.hidden=false;
    const profile=document.querySelector("#member-profile-details");
    const profileName=document.querySelector("#member-profile-name");
    const profileAddress=document.querySelector("#member-profile-address");
    const profileBlock=document.querySelector("#member-profile-block");
    if(access.memberName){nameNode.textContent="স্বাগতম, "+access.memberName;if(profileName)profileName.textContent=access.memberName;}
    if(profileAddress)profileAddress.textContent=access.address||"তথ্য দেওয়া নেই";
    if(profileBlock)profileBlock.textContent=access.block||"তথ্য দেওয়া নেই";
    if(profile)profile.hidden=false;
    const photo=document.querySelector("#member-photo");
    const photoPlaceholder=document.querySelector("#member-photo-placeholder");
    if(photo&&access.photo){
      photo.onload=()=>{photo.hidden=false;if(photoPlaceholder)photoPlaceholder.hidden=true;};
      photo.onerror=()=>{photo.hidden=true;if(photoPlaceholder)photoPlaceholder.hidden=false;};
      photo.src=access.photo;
    }
    services.hidden=false;
    notice.textContent="আপনার সদস্য অ্যাকাউন্ট সক্রিয়। স্বাগতম।";
    await loadAnnouncements(user);
  }catch(error){
    setPublicVisitorView();
    notice.textContent="সদস্য অনুমোদন যাচাই করা যায়নি। সাধারণ দর্শনার্থী হিসেবে ট্রাস্টের তথ্য ও আবেদনপত্র ব্যবহার করতে পারবেন।";
  }
});
logoutButton.addEventListener("click",async()=>{
  logoutButton.disabled=true;
  try{await signOut(auth);location.replace("index.html");}
  catch(error){emailNode.textContent="লগআউট করা যায়নি: "+(error.message||"আবার চেষ্টা করুন");logoutButton.disabled=false;}
});
