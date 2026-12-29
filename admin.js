import { auth, googleProvider } from "./firebase-config.js";
import { signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { CENTRAL_ADMIN_API_URL } from "./central-admin-config.js";

const $ = (id) => document.getElementById(id);
const loginButton=$("login"), logoutButton=$("logout"), accountStatus=$("account-status");
const message=$("message"), dashboard=$("dashboard"), roleLabel=$("role-label");
let currentUser=null;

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
    const mine=await api("getMyAdminContext",[]);
    roleLabel.textContent=mine.role;dashboard.classList.remove("admin-hidden");
    showMessage("Server-side Admin যাচাই সফল।");
    if(mine.role==="PRIMARY_ADMIN") loadSubAdmins();
    else $("subadmin-manager")?.classList.add("admin-hidden");
    $("member-id-tools")?.closest("section")?.classList.toggle("admin-hidden", mine.role!=="PRIMARY_ADMIN" && !mine.permissions.includes("members.view"));
    if(mine.role==="PRIMARY_ADMIN"||mine.permissions.includes("announcements.manage"))loadAnnouncements();
    else $("announcement-publish")?.closest(".admin-card")?.classList.add("admin-hidden");
    if(mine.role==="PRIMARY_ADMIN"||mine.permissions.includes("quiz.view"))loadQuizManagement();
    else $("quiz-management")?.classList.add("admin-hidden");
    if(mine.role==="PRIMARY_ADMIN"||mine.permissions.includes("members.view"))loadMemberAccessManager();
    else $("member-access-manager")?.classList.add("admin-hidden");
    if(mine.role==="PRIMARY_ADMIN"||mine.permissions.includes("grievances.view"))loadGrievances();
    else $("grievance-refresh")?.closest(".admin-card")?.classList.add("admin-hidden");
  }catch(e){
    // Show the actual backend error instead of incorrectly labeling every failure as missing Admin access.
    console.error("Central Admin verification failed:", e);
    dashboard.classList.add("admin-hidden");
    roleLabel.textContent="যাচাই ব্যর্থ";
    showMessage("Admin যাচাই ব্যর্থ: "+(e?.message||"অজানা Server Error")+" — লগইন করা: "+(user.email||""),true);
    accountStatus.textContent="বর্তমানে লগইন করা আছে: "+(user.email||"Google account");
    loginButton.classList.add("admin-hidden");
    logoutButton.classList.remove("admin-hidden");
  }
});

function setupAdminSectionNavigation(){
 const dash=$("dashboard");if(!dash||dash.dataset.navReady==="1")return;
 dash.dataset.navReady="1";
 const panels=[...dash.children].filter(el=>el.matches("section.admin-card"));
 if(!panels.length)return;
 const nav=document.createElement("nav");nav.className="admin-section-nav";nav.setAttribute("aria-label","Admin বিভাগ");
 const title=document.createElement("h3");title.textContent="বিভাগ নির্বাচন করুন";
 const grid=document.createElement("div");grid.className="admin-grid";
 panels.forEach((panel,index)=>{
  const h=panel.querySelector("h3,h2");if(!h)return;
  const btn=document.createElement("button");btn.type="button";btn.className="admin-card admin-nav-card";
  btn.textContent=h.textContent+"  →";
  btn.addEventListener("click",()=>{
   panel.scrollIntoView({behavior:"smooth",block:"start"});
   panel.classList.remove("admin-panel-focus");void panel.offsetWidth;panel.classList.add("admin-panel-focus");
  });
  grid.appendChild(btn);
 });
 nav.append(title,grid);dash.insertBefore(nav,dash.children[1]||null);
 const style=document.createElement("style");
 style.textContent=".admin-section-nav{margin:18px 0 24px}.admin-nav-card{width:100%;text-align:left;font:inherit;font-weight:650;color:#681c2b;cursor:pointer;transition:transform .2s,box-shadow .2s}.admin-nav-card:hover{transform:translateY(-3px);box-shadow:0 12px 28px #681c2b20}.admin-panel-focus{animation:adminPanelPulse .65s ease}@keyframes adminPanelPulse{0%{transform:translateY(12px);opacity:.65}100%{transform:translateY(0);opacity:1}}.member-bulk-panel{border:2px solid #b78d47;background:#fffaf1}.member-access-item{scroll-margin-top:18px}";
 document.head.appendChild(style);
}
\n// Approval report and announcement manager
const fmtDate = value => value ? new Date(value).toLocaleString('bn-BD',{dateStyle:'medium',timeStyle:'short'}) : '—';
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


// Quiz Management — all data is returned only after server-side Admin verification.
async function loadQuizManagement(){
 const msg=$("quiz-message"),districtHost=$("quiz-districts"),listHost=$("quiz-applications");
 if(!districtHost||!listHost)return;
 msg.textContent="কুইজের তথ্য লোড হচ্ছে…";
 try{
  const stats=await api("getQuizDashboard",[]);
  $("quiz-total").textContent=stats.total;
  $("quiz-pending").textContent=stats.pending;
  $("quiz-approved").textContent=stats.approved;
  $("quiz-unpaid").textContent=stats.unpaid;
  $("quiz-rejected").textContent=stats.rejected;
  districtHost.replaceChildren();
  const districts=Object.entries(stats.districts||{}).sort((a,b)=>a[0].localeCompare(b[0],"bn"));
  if(!districts.length)districtHost.textContent="এখনও কোনো আবেদন নেই।";
  else{
   const table=document.createElement("table");table.className="admin-table";
   const head=document.createElement("tr");
   ["জেলা","মোট আবেদন","পেমেন্ট অনুমোদিত","অপেক্ষমাণ","পেমেন্ট বাকি"].forEach(t=>{const th=document.createElement("th");th.textContent=t;head.appendChild(th)});
   table.appendChild(head);
   districts.forEach(([name,v])=>{const tr=document.createElement("tr");[name,v.applications,v.approved,v.pending,v.unpaid].forEach(x=>{const td=document.createElement("td");td.textContent=x;tr.appendChild(td)});table.appendChild(tr)});
   districtHost.appendChild(table);
  }
  const items=await api("listQuizApplications",[$("quiz-filter").value]);listHost.replaceChildren();
  if(!items.length){listHost.textContent="এই অবস্থায় কোনো আবেদন নেই।";msg.textContent="তথ্য আপডেট হয়েছে।";return;}
  items.forEach(item=>{
   const card=document.createElement("article");card.className="admin-card";
   const title=document.createElement("h4");title.textContent=item.name+" · "+item.reference;
   const detail=document.createElement("p");detail.style.whiteSpace="pre-wrap";
   detail.textContent="মোবাইল: "+item.mobile+"\nঠিকানা: "+item.address+"\nব্লক: "+item.block+"\nজেলা: "+item.district+"\nUTR: "+(item.utr||"জমা নেই")+"\nপেমেন্ট অবস্থা: "+item.paymentStatus+"\nআবেদনের সময়: "+fmtDate(item.submittedAt);
   card.append(title,detail);
   if(item.paymentStatus==="অপেক্ষমাণ"){
    const approve=document.createElement("button");approve.className="admin-btn";approve.type="button";approve.textContent="UTR যাচাই করে Approve";
    const reject=document.createElement("button");reject.className="admin-btn secondary";reject.type="button";reject.textContent="Reject";
    const note=document.createElement("input");note.className="admin-field";note.placeholder="Admin নোট (ঐচ্ছিক)";note.maxLength=500;
    approve.addEventListener("click",async()=>{if(!confirm("UTR মিলিয়ে দেখেছেন এবং পেমেন্ট পেয়েছেন?"))return;approve.disabled=true;try{await api("reviewQuizPayment",[item.reference,"যাচাই হয়েছে",note.value]);await loadQuizManagement()}catch(e){msg.textContent=e.message;approve.disabled=false}});
    reject.addEventListener("click",async()=>{if(!confirm("এই পেমেন্ট দাবি বাতিল করবেন?"))return;reject.disabled=true;try{await api("reviewQuizPayment",[item.reference,"বাতিল",note.value]);await loadQuizManagement()}catch(e){msg.textContent=e.message;reject.disabled=false}});
    card.append(note,approve,reject);
   }
   listHost.appendChild(card);
  });
  msg.textContent="কুইজের তথ্য আপডেট হয়েছে।";
 }catch(e){msg.textContent=e.message||"Quiz data লোড করা যায়নি।";}
}
$("quiz-refresh")?.addEventListener("click",loadQuizManagement);
$("quiz-filter")?.addEventListener("change",loadQuizManagement);

const MEMBER_MODULES=[
 ["id-card","ডিজিটাল সদস্য পরিচয়পত্র"],["notice","নোটিশ ও ঘোষণা বোর্ড"],
 ["event","অনুষ্ঠান ও সভায় অংশগ্রহণ"],["program","কর্মসূচির ছবি ও বিবরণ জমা"],
 ["grievance","অভিযোগ ও অনিয়ম জানান"]
];
async function loadMemberAccessManager(){
 const host=$("member-access-list"),msg=$("member-access-message");
 if(!host)return;host.textContent="সদস্য তালিকা লোড হচ্ছে…";
 try{
  const members=await api("listMemberAccounts",[]);
  host.replaceChildren();
  if(!members.length){host.textContent="এখনও কোনো সক্রিয় সদস্য অ্যাকাউন্ট নেই।";return;}

  // Bulk permission toolbar: select members and services independently.
  const bulk=document.createElement("section");bulk.className="admin-card member-bulk-panel";
  const bulkTitle=document.createElement("h4");bulkTitle.textContent="একসঙ্গে একাধিক সদস্যকে App Access দিন";
  const bulkHelp=document.createElement("p");bulkHelp.className="admin-muted";bulkHelp.textContent="প্রথমে সদস্য নির্বাচন করুন, তারপর কোন কোন পরিষেবা দিতে চান টিক দিন। নির্বাচিত পরিষেবাগুলি সদস্যদের আগের Permission-এর সঙ্গে যোগ হবে। আগে থেকে থাকা Access বজায় থাকবে।";
  const memberTools=document.createElement("div");memberTools.className="admin-row";
  const selectAllLabel=document.createElement("label");selectAllLabel.style.cssText="display:flex;align-items:center;gap:8px";
  const selectAll=document.createElement("input");selectAll.type="checkbox";selectAll.id="member-access-select-all";
  const selectAllText=document.createElement("strong");selectAllText.textContent="সব সক্রিয় সদস্য নির্বাচন করুন ("+members.length+")";
  selectAllLabel.append(selectAll,selectAllText);memberTools.append(selectAllLabel);
  const serviceBox=document.createElement("div");serviceBox.className="admin-row";
  const serviceTitle=document.createElement("strong");serviceTitle.textContent="যে পরিষেবাগুলি দেবেন:";
  const serviceChecks=[];
  MEMBER_MODULES.forEach(([key,label])=>{
   const wrap=document.createElement("label");wrap.style.cssText="display:flex;align-items:center;gap:8px";
   const cb=document.createElement("input");cb.type="checkbox";cb.value=key;cb.className="member-bulk-service";
   const textNode=document.createElement("span");textNode.textContent=label;wrap.append(cb,textNode);serviceBox.append(wrap);serviceChecks.push(cb);
  });
  const bulkAction=document.createElement("button");bulkAction.type="button";bulkAction.className="admin-btn";bulkAction.textContent="নির্বাচিত সদস্যদের Permission দিন";
  const bulkStatus=document.createElement("p");bulkStatus.className="admin-status";bulkStatus.setAttribute("aria-live","polite");
  bulk.append(bulkTitle,bulkHelp,memberTools,serviceTitle,serviceBox,bulkAction,bulkStatus);
  host.appendChild(bulk);

  const memberCards=[];
  members.forEach(member=>{
   const card=document.createElement("article");card.className="admin-card member-access-item";
   const top=document.createElement("div");top.className="admin-top";
   const heading=document.createElement("h4");heading.textContent=(member.email||"ইমেল নেই")+" · "+(member.mobile||"মোবাইল নেই");
   const selectWrap=document.createElement("label");selectWrap.style.cssText="display:flex;align-items:center;gap:8px";
   const pick=document.createElement("input");pick.type="checkbox";pick.className="member-bulk-pick";pick.value=member.uid;
   const pickText=document.createElement("span");pickText.textContent="Bulk-এর জন্য নির্বাচন";
   selectWrap.append(pick,pickText);top.append(heading,selectWrap);
   const note=document.createElement("p");note.className="admin-muted";note.textContent="নিচের টিকগুলি এই সদস্যের বর্তমান Access।";
   const controls=document.createElement("div");controls.className="admin-row";
   MEMBER_MODULES.forEach(([key,label])=>{
    const wrap=document.createElement("label");wrap.style.cssText="display:flex;align-items:center;gap:8px";
    const input=document.createElement("input");input.type="checkbox";input.value=key;input.checked=(member.permissions||[]).includes(key);
    const span=document.createElement("span");span.textContent=label;wrap.append(input,span);controls.appendChild(wrap);
   });
   const save=document.createElement("button");save.type="button";save.className="admin-btn";save.textContent="শুধু এই সদস্যের Permission সংরক্ষণ";
   save.addEventListener("click",async()=>{
    save.disabled=true;msg.textContent="Permission সংরক্ষণ হচ্ছে…";
    try{
     const selected=[...controls.querySelectorAll('input[type="checkbox"]:checked')].map(x=>x.value);
     await api("setMemberPermissions",[member.uid,selected]);
     member.permissions=selected;msg.textContent=(member.email||member.uid)+"-এর Permission সংরক্ষিত হয়েছে।";
    }catch(e){msg.textContent=e.message||"Permission সংরক্ষণ হয়নি।";}
    finally{save.disabled=false;}
   });
   card.append(top,note,controls,save);host.appendChild(card);
   memberCards.push({member,pick,controls});
  });
  const updateSelectAll=()=>{
   const picked=memberCards.filter(x=>x.pick.checked).length;
   selectAll.checked=picked===memberCards.length;
   selectAll.indeterminate=picked>0&&picked<memberCards.length;
  };
  selectAll.addEventListener("change",()=>{memberCards.forEach(x=>x.pick.checked=selectAll.checked);updateSelectAll();});
  memberCards.forEach(x=>x.pick.addEventListener("change",updateSelectAll));
  bulkAction.addEventListener("click",async()=>{
   const chosen=memberCards.filter(x=>x.pick.checked);
   const permissions=serviceChecks.filter(x=>x.checked).map(x=>x.value);
   if(!chosen.length){bulkStatus.textContent="অন্তত একজন সদস্য নির্বাচন করুন।";return;}
   if(!permissions.length){bulkStatus.textContent="অন্তত একটি পরিষেবা নির্বাচন করুন।";return;}
   if(!confirm(chosen.length+" জন নির্বাচিত সদস্যের Permission নির্ধারিত পরিষেবা অনুযায়ী সংরক্ষণ করবেন?"))return;
   bulkAction.disabled=true;bulkStatus.textContent="একসঙ্গে Permission আপডেট হচ্ছে…";
   try{
    let completed=0;
    for(const entry of chosen){
     const merged=[...new Set([...(entry.member.permissions||[]),...permissions])];
     await api("setMemberPermissions",[entry.member.uid,merged]);
     entry.member.permissions=merged;
     entry.controls.querySelectorAll('input[type="checkbox"]').forEach(cb=>cb.checked=merged.includes(cb.value));
     completed++;
     bulkStatus.textContent=completed+"/"+chosen.length+" জন সদস্য আপডেট হয়েছে…";
    }
    bulkStatus.textContent=completed+" জন সদস্যের নির্বাচিত Access যোগ হয়েছে।";
    msg.textContent="Bulk Permission সফলভাবে সংরক্ষিত হয়েছে।";
   }catch(e){bulkStatus.textContent=e.message||"Bulk Permission সংরক্ষণ হয়নি।";}
   finally{bulkAction.disabled=false;}
  });
  msg.textContent=members.length+"টি সক্রিয় সদস্য অ্যাকাউন্ট পাওয়া গেছে।";
 }catch(e){host.textContent=e.message||"সদস্য তালিকা লোড হয়নি।";}
}
$("member-access-refresh")?.addEventListener("click",loadMemberAccessManager);


// Sub-Admin management: only the Primary Admin sees and can operate these controls.
const SUBADMIN_PERMISSIONS=[
 ["members.view","সদস্য তালিকা ও ID তথ্য দেখা"],["members.review","সদস্য অনুমোদন ও সদস্য Permission পরিচালনা"],
 ["announcements.manage","নোটিশ / Announcement পরিচালনা"],["grievances.view","অভিযোগ দেখা"],
 ["grievances.manage","অভিযোগের অবস্থা পরিবর্তন"],["quiz.view","Quiz আবেদন ও রিপোর্ট দেখা"],
 ["quiz.review","Quiz পেমেন্ট যাচাই / Approve / Reject"]
];
function permissionChecks(host,selected=[]){
 host.replaceChildren();
 SUBADMIN_PERMISSIONS.forEach(([key,label])=>{
  const wrap=document.createElement("label");wrap.style.display="flex";wrap.style.alignItems="center";wrap.style.gap="8px";
  const cb=document.createElement("input");cb.type="checkbox";cb.value=key;cb.checked=selected.includes(key);
  const span=document.createElement("span");span.textContent=label;wrap.append(cb,span);host.append(wrap);
 });
}
async function loadSubAdmins(){
 const host=$("subadmin-list"),msg=$("subadmin-message");if(!host)return;
 host.textContent="Sub-Admin তালিকা লোড হচ্ছে…";
 try{
  const admins=await api("listAdmins",[]);host.replaceChildren();
  const subs=admins.filter(a=>a.role==="SUB_ADMIN");
  if(!subs.length){host.textContent="এখনও কোনো Sub-Admin তৈরি হয়নি।";return;}
  subs.forEach(admin=>{
   const card=document.createElement("article");card.className="admin-card";
   const heading=document.createElement("h4");heading.textContent=admin.email+" · "+(admin.active?"সক্রিয়":"বন্ধ");
   const checks=document.createElement("div");checks.className="admin-row";permissionChecks(checks,admin.permissions||[]);
   const save=document.createElement("button");save.type="button";save.className="admin-btn";save.textContent="Permission সংরক্ষণ";
   save.addEventListener("click",async()=>{
    save.disabled=true;
    try{const selected=[...checks.querySelectorAll('input:checked')].map(x=>x.value);await api("setSubAdminPermissions",[admin.email,selected]);msg.textContent=admin.email+"-এর Permission আপডেট হয়েছে।";}
    catch(e){msg.textContent=e.message||"Permission আপডেট হয়নি।";}
    finally{save.disabled=false;}
   });
   const allMembers=document.createElement("button");allMembers.type="button";allMembers.className="admin-btn";allMembers.textContent="সব সদস্যের Access দিন";
   allMembers.addEventListener("click",async()=>{
    if(!confirm(admin.email+"-কে সব সদস্যের তথ্য দেখা ও সদস্য-অনুমোদন পরিচালনার Access দেবেন?"))return;
    allMembers.disabled=true;
    try{const granted=Array.from(new Set([...(admin.permissions||[]),"members.view","members.review"]));await api("setSubAdminPermissions",[admin.email,granted]);msg.textContent=admin.email+"-কে সব সদস্যের Access দেওয়া হয়েছে।";await loadSubAdmins();}
    catch(e){msg.textContent=e.message||"Access দেওয়া যায়নি।";allMembers.disabled=false;}
   });
   const toggle=document.createElement("button");toggle.type="button";toggle.className="admin-btn secondary";toggle.textContent=admin.active?"Access সম্পূর্ণ বন্ধ করুন":"Access আবার চালু করুন";
   toggle.addEventListener("click",async()=>{
    if(!confirm(admin.email+"-এর Sub-Admin Access "+(admin.active?"বন্ধ":"চালু")+" করবেন?"))return;
    toggle.disabled=true;try{await api("setSubAdminActive",[admin.email,!admin.active]);await loadSubAdmins();}
    catch(e){msg.textContent=e.message||"Access পরিবর্তন হয়নি।";toggle.disabled=false;}
   });
   card.append(heading,checks,save,allMembers,toggle);host.append(card);
  });
 }catch(e){host.textContent=e.message||"Sub-Admin তালিকা লোড হয়নি।";}
}
$("subadmin-create")?.addEventListener("click",async()=>{
 const email=$("subadmin-email").value.trim(),msg=$("subadmin-message"),btn=$("subadmin-create");
 const selected=[...$("subadmin-new-permissions").querySelectorAll('input:checked')].map(x=>x.value);
 if(!email){msg.textContent="Sub-Admin Gmail লিখুন।";return;}
 btn.disabled=true;msg.textContent="Sub-Admin তৈরি হচ্ছে…";
 try{await api("createSubAdmin",[email,selected]);$("subadmin-email").value="";permissionChecks($("subadmin-new-permissions"));msg.textContent="Sub-Admin তৈরি হয়েছে। তিনি এই Gmail দিয়ে Admin Panel-এ প্রবেশ করতে পারবেন।";await loadSubAdmins();}
 catch(e){msg.textContent=e.message||"Sub-Admin তৈরি হয়নি।";}
 finally{btn.disabled=false;}
});
$("subadmin-refresh")?.addEventListener("click",loadSubAdmins);
permissionChecks($("subadmin-new-permissions"));
