import { auth } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { CENTRAL_ADMIN_API_URL } from "./central-admin-config.js";
const status=document.querySelector("#notice-status"),list=document.querySelector("#notice-list");
onAuthStateChanged(auth,async user=>{
 if(!user){location.replace("index.html");return;}
 try{
  const token=await user.getIdToken();
  const res=await fetch(CENTRAL_ADMIN_API_URL,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"getActiveAnnouncements",args:[token]})});
  const payload=await res.json();if(!res.ok||!payload.ok)throw new Error(payload.message||"ঘোষণা আনা যায়নি।");
  const items=Array.isArray(payload.data)?payload.data:[];
  list.replaceChildren();
  if(!items.length){status.textContent="এই মুহূর্তে নতুন কোনো ঘোষণা নেই।";return;}
  status.textContent=items.length+"টি ঘোষণা পাওয়া গেছে।";
  items.forEach(item=>{const article=document.createElement("article");article.className="notice-card";const h=document.createElement("h3");h.textContent=item.title||"ট্রাস্টের ঘোষণা";const p=document.createElement("p");p.textContent=item.body||"";article.append(h,p);if(item.createdAt){const date=document.createElement("small");date.className="notice-date";date.textContent=new Date(item.createdAt).toLocaleDateString("bn-BD");article.append(date);}list.append(article);});
 }catch(e){status.textContent=e.message+" নিরাপত্তার কারণে ঘোষণা দেখানো যাচ্ছে না।";}
});