import { auth } from "./firebase-config.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { CENTRAL_ADMIN_API_URL } from "./central-admin-config.js";
const nameNode=document.querySelector("#welcome-name"),emailNode=document.querySelector("#member-email"),profileCard=document.querySelector("#member-profile-card");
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
  if(profileCard)profileCard.hidden=false;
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
   photo.onerror=()=>{photo.hidden=true;if(photoPlaceholder)photoPlaceholder.hidden=false;notice.textContent="আপনার সদস্যপদ অনুমোদিত। তবে Member Sheet-এর Photo লিংক/ফাইলটি পড়া যাচ্ছে না; Admin-কে Photo কলামটি পরীক্ষা করতে বলুন।";};
   photo.src=access.photo;
  }
  services.hidden=false;notice.textContent="আপনার সদস্য অ্যাকাউন্ট Admin দ্বারা অনুমোদিত হয়েছে।";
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
  }catch(announcementError){console.warn("Announcement fetch unavailable",announcementError);}

 }catch(error){notice.textContent=error.message+" নিরাপত্তার জন্য সদস্য পরিষেবা দেখানো হচ্ছে না।";notice.insertAdjacentHTML("beforeend",' <a href="activate.html">Activation পেজ</a>');}
});
logoutButton.addEventListener("click",async()=>{logoutButton.disabled=true;try{await signOut(auth);location.replace("index.html");}catch(error){emailNode.textContent="লগআউট করা যায়নি: "+(error.message||"আবার চেষ্টা করুন");logoutButton.disabled=false;}});
