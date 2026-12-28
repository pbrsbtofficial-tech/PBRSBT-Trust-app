import { auth } from "./firebase-config.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { CENTRAL_ADMIN_API_URL } from "./central-admin-config.js";

const nameNode=document.querySelector("#welcome-name");
const emailNode=document.querySelector("#member-email");
const profileCard=document.querySelector("#member-profile-card");
const logoutButton=document.querySelector("#logout");
const refreshButton=document.querySelector("#app-refresh");
const services=document.querySelector("#services-grid");
const notice=document.querySelector("#access-notice");
const idCardUrl="AKfycbxUIgCpt6AFSwoX7bqWfac1WnN-qFbyV7FdoU3_dJvxA8XB-HsIU6qzV0Vr6qD38ZYv";

function applyMemberPermissions(access){
  const allowed=new Set(Array.isArray(access.permissions)?access.permissions:[]);
  document.querySelectorAll("[data-member-only]").forEach(node=>{
    const key=node.getAttribute("data-member-only"), permitted=allowed.has(key);
    node.hidden=!permitted;
    if(permitted){node.removeAttribute("aria-hidden");node.style.removeProperty("display");}
    else{node.setAttribute("aria-hidden","true");node.style.setProperty("display","none","important");}
  });
}
function setPublicVisitorView(){
  services.hidden=false;
  if(profileCard) profileCard.hidden=true;
  if(logoutButton) logoutButton.hidden=true;
  // Hide the five member-only options from general visitors.
  document.querySelectorAll("[data-member-only],a[href*=governance i],[data-access=governance],.governance-only").forEach(node=>{
    node.hidden=true;
    node.setAttribute("aria-hidden","true");
    node.style.setProperty("display","none","important");
  });
  // Also catch a Governance card even if its destination URL has a different name.
  services.querySelectorAll(".service").forEach(node=>{
    const heading=node.querySelector("h3");
    if(heading&&/governance/i.test(heading.textContent.trim())){
      node.hidden=true;
      node.setAttribute("aria-hidden","true");
      node.style.setProperty("display","none","important");
    }
  });
}
async function checkApproval(user){
  if(!CENTRAL_ADMIN_API_URL) throw new Error("সদস্য অনুমোদন সার্ভার এখনো সংযুক্ত হয়নি।");
  const token=await user.getIdToken();
  const response=await fetch(CENTRAL_ADMIN_API_URL,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"getMemberAccessStatus",args:[token]})});
  const raw=await response.text();let payload;
  try{payload=JSON.parse(raw);}catch(_){
    const hint=raw.trim().startsWith("<")?"সার্ভার JSON-এর বদলে HTML পাঠিয়েছে। Worker-এর GAS_URL ও Apps Script Web App deployment পরীক্ষা করুন।":"সার্ভার থেকে বৈধ JSON পাওয়া যায়নি।";
    throw new Error(hint+" (HTTP "+response.status+")");
  }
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
    notice.textContent="আপনি সাধারণ দর্শনার্থী হিসেবে প্রবেশ করেছেন। ট্রাস্টের সাধারণ তথ্য ও অনুমোদিত আবেদন পরিষেবা ব্যবহার করতে পারবেন। সদস্যপদ পেতে সদস্যপদ আবেদন অপশনে আবেদন করুন।";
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
      notice.innerHTML="আপনার সদস্যপদ এখনো সক্রিয় নয়। আপনি এখনই <strong>সদস্যপদ আবেদন</strong> অপশনে গিয়ে আবেদন করুন।";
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
    applyMemberPermissions(access);
    services.hidden=false;
    notice.textContent="আপনার সদস্য অ্যাকাউন্ট সক্রিয়। স্বাগতম। আপনার জন্য Admin-অনুমোদিত পরিষেবাগুলি দেখানো হচ্ছে।";
    await loadAnnouncements(user);
  }catch(error){
    setPublicVisitorView();
    notice.textContent="আপনার সদস্যপদ যাচাই করা যায়নি। আপাতত সাধারণ দর্শনার্থী হিসেবে অনুমোদিত বিভাগগুলি ব্যবহার করুন। সদস্যপদ পেতে সদস্যপদ আবেদন অপশনে আবেদন করুন।";
  }
});
if(refreshButton){
  refreshButton.addEventListener("click",()=>{
    refreshButton.disabled=true;
    refreshButton.textContent="রিফ্রেশ হচ্ছে…";
    window.location.reload();
  });
}
logoutButton.addEventListener("click",async()=>{
  logoutButton.disabled=true;
  try{await signOut(auth);location.replace("index.html");}
  catch(error){emailNode.textContent="লগআউট করা যায়নি: "+(error.message||"আবার চেষ্টা করুন");logoutButton.disabled=false;}
});
