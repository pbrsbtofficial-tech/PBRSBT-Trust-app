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
    loadApprovalDashboard(); loadAnnouncements();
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


// Approval report and announcement manager
const fmtDate = value => value ? new Date(value).toLocaleString('bn-BD',{dateStyle:'medium',timeStyle:'short'}) : '—';
async function loadApprovalDashboard(){
 const from=$("history-from")?.value||"",to=$("history-to")?.value||"";
 const host=$("approval-history"); if(host)host.textContent="রিপোর্ট লোড হচ্ছে…";
 try{
  const data=await api("getApprovalDashboard",[from,to]);
  $("stat-today").textContent=String(data.todayApproved??0);
  $("stat-total").textContent=String(data.totalApproved??0);
  $("stat-pending").textContent=String(data.pending??0);
  if(!data.history?.length){host.textContent="এই তারিখসীমায় কোনো Approval History নেই।";return;}
  const table=document.createElement("table");table.className="admin-table";
  const head=document.createElement("thead");head.innerHTML="<tr><th>অনুমোদনের তারিখ</th><th>সদস্য Email</th><th>Mobile</th><th>অনুমোদনকারী Admin</th></tr>";table.appendChild(head);
  const body=document.createElement("tbody");
  data.history.forEach(item=>{const tr=document.createElement("tr");[fmtDate(item.approvedAt),item.email,item.mobile,item.approvedBy].forEach(value=>{const td=document.createElement("td");td.textContent=value||"—";tr.appendChild(td);});body.appendChild(tr);});
  table.appendChild(body);host.replaceChildren(table);
 }catch(e){host.textContent=e.message||"রিপোর্ট লোড করা যায়নি।";}
}
async function loadAnnouncements(){
 const host=$("announcement-list");if(!host)return;host.textContent="ঘোষণা লোড হচ্ছে…";
 try{
  const items=await api("listAnnouncements",[]);host.replaceChildren();
  if(!items.length){host.textContent="এখনও কোনো ঘোষণা তৈরি হয়নি।";return;}
  items.forEach(item=>{
   const card=document.createElement("article");card.className="admin-card";
   const title=document.createElement("h4");title.textContent=item.title;
   const body=document.createElement("p");body.textContent=item.body;
   const meta=document.createElement("p");meta.className="admin-muted";meta.textContent=fmtDate(item.createdAt)+" · "+item.createdBy+" · "+(item.active?"প্রকাশিত":"বন্ধ");
   card.append(title,body,meta);
   if(item.active){const btn=document.createElement("button");btn.className="admin-btn secondary";btn.type="button";btn.textContent="Popup বন্ধ করুন";btn.addEventListener("click",async()=>{btn.disabled=true;try{await api("deactivateAnnouncement",[item.id]);await loadAnnouncements();}catch(e){$("announcement-message").textContent=e.message;btn.disabled=false;}});card.appendChild(btn);}
   host.appendChild(card);
  });
 }catch(e){host.textContent=e.message||"ঘোষণা লোড করা যায়নি।";}
}
$("analytics-refresh")?.addEventListener("click",loadApprovalDashboard);
$("history-from")?.addEventListener("change",loadApprovalDashboard);
$("history-to")?.addEventListener("change",loadApprovalDashboard);
$("announcement-publish")?.addEventListener("click",async()=>{
 const btn=$("announcement-publish"),msg=$("announcement-message");
 btn.disabled=true;msg.textContent="প্রকাশ করা হচ্ছে…";
 try{
  await api("publishAnnouncement",[$("announcement-title").value,$("announcement-body").value]);
  $("announcement-title").value="";$("announcement-body").value="";
  msg.textContent="ঘোষণা সফলভাবে Publish হয়েছে।";await loadAnnouncements();
 }catch(e){msg.textContent=e.message||"ঘোষণা Publish হয়নি।";}
 finally{btn.disabled=false;}
});


// Confidential grievance inbox for authorized administrators.
async function loadGrievances(){
 const host=$("grievance-list");if(!host)return;host.textContent="অভিযোগ লোড হচ্ছে…";
 try{
  const items=await api("listGrievances",[]);host.replaceChildren();
  if(!items.length){host.textContent="এখনও কোনো অভিযোগ জমা পড়েনি।";return;}
  items.forEach(item=>{
   const card=document.createElement("article");card.className="admin-card";
   const heading=document.createElement("h4");heading.textContent=item.subject+" · "+item.category;
   const meta=document.createElement("p");meta.className="admin-muted";meta.textContent="রেফারেন্স: "+item.id+" | "+item.email+" | "+item.mobile+" | "+fmtDate(item.submittedAt);
   const details=document.createElement("p");details.style.whiteSpace="pre-wrap";details.textContent=item.details;
   const extra=document.createElement("p");extra.style.whiteSpace="pre-wrap";extra.textContent=[
    item.incidentDate?"ঘটনার তারিখ: "+item.incidentDate:"",
    item.location?"স্থান: "+item.location:"",
    item.against?"অভিযোগের বিষয়/ব্যক্তি: "+item.against:"",
    item.requestedAction?"প্রত্যাশিত ব্যবস্থা: "+item.requestedAction:"",
    item.contactPreference?"যোগাযোগ: "+item.contactPreference:"",
    item.adminNote?"Admin নোট: "+item.adminNote:""
   ].filter(Boolean).join("\\n");
   card.append(heading,meta,details,extra);
   if(item.evidenceUrl){const link=document.createElement("a");link.href=item.evidenceUrl;link.target="_blank";link.rel="noopener noreferrer";link.textContent="সংযুক্ত প্রমাণ খুলুন";card.appendChild(link);}
   const row=document.createElement("div");row.className="admin-row";row.style.marginTop="12px";
   const select=document.createElement("select");select.className="admin-field";
   [["RECEIVED","নতুন"],["IN_REVIEW","পর্যালোচনায়"],["RESOLVED","সমাধান হয়েছে"],["CLOSED","বন্ধ"]].forEach(([v,t])=>{const o=document.createElement("option");o.value=v;o.textContent=t;select.appendChild(o);});select.value=item.status||"RECEIVED";
   const note=document.createElement("textarea");note.className="admin-field";note.rows=2;note.maxLength=2000;note.placeholder="Admin-এর অভ্যন্তরীণ নোট (ঐচ্ছিক)";note.value=item.adminNote||"";
   const save=document.createElement("button");save.type="button";save.className="admin-btn";save.textContent="অবস্থা সংরক্ষণ";
   save.addEventListener("click",async()=>{save.disabled=true;try{await api("updateGrievanceStatus",[item.id,select.value,note.value]);await loadGrievances();}catch(e){details.textContent+="\\n"+e.message;save.disabled=false;}});
   row.append(select,save);card.append(row,note);host.appendChild(card);
  });
 }catch(e){host.textContent=e.message||"অভিযোগ লোড করা যায়নি।";}
}
$("grievance-refresh")?.addEventListener("click",loadGrievances);
