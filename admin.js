import { auth, googleProvider } from "./firebase-config.js";
import { signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { CENTRAL_ADMIN_API_URL } from "./central-admin-config.js";

const $ = (id) => document.getElementById(id);
const loginButton=$("login"), logoutButton=$("logout"), accountStatus=$("account-status");
const message=$("message"), dashboard=$("dashboard"), roleLabel=$("role-label");
const lookupButton=$("member-lookup"), issueButton=$("member-issue-code");
const mobileInput=$("member-mobile"), resultNode=$("member-result"), detailsNode=$("member-details");
let currentUser=null, matchedMobile="";

function showMessage(t,err=false){message.textContent=t;message.style.color=err?"#a12622":"";}
async function api(action,args){
  if(!CENTRAL_ADMIN_API_URL) throw new Error("Central Admin API URL সেট করা হয়নি। নতুন Apps Script ও আলাদা Worker deploy হওয়ার পর central-admin-config.js-এ URL বসাতে হবে।");
  const user=auth.currentUser;if(!user) throw new Error("প্রথমে Admin Google account দিয়ে লগইন করুন।");
  const token=await user.getIdToken();
  const response=await fetch(CENTRAL_ADMIN_API_URL,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,args:[token,...args]})});
  const payload=await response.json();
  if(!response.ok||!payload.ok) throw new Error(payload.message||"Admin API অনুরোধ ব্যর্থ হয়েছে।");
  return payload.data;
}
loginButton.addEventListener("click",async()=>{
  loginButton.disabled=true;showMessage("Google দিয়ে লগইন হচ্ছে…");
  try{await signInWithPopup(auth,googleProvider);}catch(e){showMessage(e.message||"লগইন হয়নি।",true);}finally{loginButton.disabled=false;}
});
logoutButton.addEventListener("click",async()=>{try{await signOut(auth);}catch(e){showMessage(e.message,true);}});
onAuthStateChanged(auth,async(user)=>{
  currentUser=user;dashboard.classList.add("admin-hidden");logoutButton.classList.toggle("admin-hidden",!user);loginButton.classList.toggle("admin-hidden",!!user);
  if(!user){accountStatus.textContent="এখন কোনো Google account লগইন করা নেই।";roleLabel.textContent="Server verification বাকি";return;}
  accountStatus.textContent="লগইন: "+(user.email||"Google account");
  if(!CENTRAL_ADMIN_API_URL){roleLabel.textContent="Backend deploy বাকি";showMessage("Google login হয়েছে; কিন্তু server-side Admin যাচাই চালু নয়। কোনো Admin control এখনো ব্যবহারযোগ্য নয়।",true);return;}
  try{
    const admins=await api("listAdmins",[]);
    const mine=admins.find(a=>String(a.email).toLowerCase()===String(user.email).toLowerCase()&&a.active);
    if(!mine) throw new Error("এই account সক্রিয় Admin তালিকায় নেই।");
    roleLabel.textContent=mine.role;dashboard.classList.remove("admin-hidden");
    showMessage("Server-side Admin যাচাই সফল।");
  }catch(e){roleLabel.textContent="Access denied";showMessage(e.message,true);}
});
lookupButton.addEventListener("click",async()=>{
  lookupButton.disabled=true;issueButton.disabled=true;detailsNode.textContent="";matchedMobile="";
  try{
    const mobile=mobileInput.value.trim();const data=await api("findMemberForApproval",[mobile]);
    if(!data.found||!data.matches?.length){resultNode.textContent="এই নম্বরে কোনো সদস্যের রেকর্ড পাওয়া যায়নি।";return;}
    if(data.matches.length!==1){resultNode.textContent="একাধিক রেকর্ড পাওয়া গেছে। নিরাপত্তার কারণে Code তৈরি বন্ধ রাখা হয়েছে।";detailsNode.textContent=JSON.stringify(data.matches.map(x=>({rowNumber:x.rowNumber,details:x.details})),null,2);return;}
    matchedMobile=mobile;detailsNode.textContent=JSON.stringify(data.matches[0].details,null,2);
    resultNode.textContent="একটি রেকর্ড পাওয়া গেছে। তথ্য যাচাই করে তারপর Activation Code তৈরি করুন।";issueButton.disabled=false;
  }catch(e){resultNode.textContent=e.message;}finally{lookupButton.disabled=false;}
});
issueButton.addEventListener("click",async()=>{
  issueButton.disabled=true;
  try{
    const data=await api("issueMemberActivationCode",[matchedMobile]);
    resultNode.textContent="Activation Code: "+data.activationCode+" | মেয়াদ: "+new Date(data.expiresAt).toLocaleString("bn-BD")+". Code সদস্যকে ব্যক্তিগতভাবে দিন; এটি আবার দেখানো হবে না।";
    detailsNode.textContent="";matchedMobile="";
  }catch(e){resultNode.textContent=e.message;issueButton.disabled=false;}
});

const pendingRefresh=$("pending-refresh"),pendingList=$("pending-list");
if(pendingRefresh) pendingRefresh.addEventListener("click",async()=>{
 pendingRefresh.disabled=true;pendingList.textContent="লোড হচ্ছে…";
 try{
  const items=await api("listPendingMemberApprovals",[]);
  pendingList.textContent="";
  if(!items.length){pendingList.textContent="কোনো Pending request নেই।";return;}
  items.forEach(item=>{
   const card=document.createElement("article");card.className="admin-card";
   const info=document.createElement("p");info.textContent=item.email+" · "+item.mobile+" · "+(item.memberFound?"Sheet record matched":"Sheet record missing");
   card.appendChild(info);
   if(item.photo){const link=document.createElement("a");link.href=item.photo;link.target="_blank";link.rel="noopener noreferrer";link.textContent="সদস্যের Photo দেখুন";card.appendChild(link);}
   const approve=document.createElement("button");approve.className="admin-btn";approve.type="button";approve.textContent="Approve";
   approve.addEventListener("click",async()=>{approve.disabled=true;try{await api("approveMemberRequest",[item.uid]);card.remove();}catch(e){showMessage(e.message,true);approve.disabled=false;}});
   card.appendChild(approve);pendingList.appendChild(card);
  });
 }catch(e){pendingList.textContent=e.message;}finally{pendingRefresh.disabled=false;}
});
