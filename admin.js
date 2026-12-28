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
    const admins=await api("listAdmins",[]);
    const mine=admins.find(a=>String(a.email).toLowerCase()===String(user.email).toLowerCase()&&a.active);
    if(!mine) throw new Error("এই account সক্রিয় Admin তালিকায় নেই।");
    roleLabel.textContent=mine.role;dashboard.classList.remove("admin-hidden");
    showMessage("Server-side Admin যাচাই সফল।");
    loadAnnouncements();
    loadQuizManagement();
  }catch(e){
    // Do not reveal any admin interface or backend details to non-admin accounts.
    document.body.innerHTML = `
      <main style="min-height:100vh;display:grid;place-items:center;padding:24px;background:#f5f1e9;font-family:system-ui,sans-serif">
        <section style="width:min(440px,100%);box-sizing:border-box;text-align:center;background:#fffefa;border:1px solid #e9e3d9;border-radius:22px;padding:32px 24px;box-shadow:0 18px 50px #33251b12">
          <div style="font-size:42px;margin-bottom:12px" aria-hidden="true">🔒</div>
          <h1 style="margin:0 0 10px;color:#8b1e2d;font-size:25px">No Access</h1>
          <p style="margin:0;color:#554b45;line-height:1.7">এই Google Account-এর Admin Panel ব্যবহারের অনুমতি নেই।</p>
          <p style="margin:12px 0 0;color:#776d66;font-size:13px">প্রবেশাধিকার পেতে Primary Admin-এর সঙ্গে যোগাযোগ করুন।</p>
          <a href="index.html" style="display:inline-block;margin-top:22px;padding:11px 20px;border-radius:10px;background:#252525;color:white;text-decoration:none">মূল পেজে ফিরে যান</a>
        </section>
      </main>`;
  }
});
// Approval report and announcement manager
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
