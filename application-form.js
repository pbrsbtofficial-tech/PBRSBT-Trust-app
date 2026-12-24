import { auth } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { CENTRAL_ADMIN_API_URL } from "./central-admin-config.js";
const form=document.querySelector("#application-form"),statusNode=document.querySelector("#form-status"),submitButton=document.querySelector("#submit-application");
let currentUser=null;
const fields=()=>Object.fromEntries(new FormData(form).entries());
function message(text,type){statusNode.textContent=text;statusNode.className="form-status "+type;}
onAuthStateChanged(auth,async user=>{currentUser=user;if(!user){location.replace("index.html");return;}const email=document.querySelector("#email"),name=document.querySelector("#memberName"),mobile=document.querySelector("#mobile");if(email&&!email.value)email.value=user.email||"";if(name&&!name.value)name.value=user.displayName||"";try{const token=await user.getIdToken();const res=await fetch(CENTRAL_ADMIN_API_URL,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"getMemberAccessStatus",args:[token]})});const payload=await res.json();if(!res.ok||!payload.ok||!payload.data||!payload.data.approved)throw new Error("শুধু অনুমোদিত সদস্য আবেদন জমা দিতে পারবেন।");if(mobile&&payload.data.mobile){mobile.value=payload.data.mobile;mobile.readOnly=true;}}catch(e){message(e.message||"সদস্য অনুমোদন যাচাই করা যায়নি।","error");submitButton.disabled=true;}});
function fileData(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve({name:file.name,mimeType:file.type,data:String(reader.result).split(",")[1]||""});reader.onerror=()=>reject(new Error("ছবি পড়া যায়নি।"));reader.readAsDataURL(file);});}
const photoInput=document.querySelector("#photos");
if(photoInput)photoInput.addEventListener("change",()=>{const host=document.querySelector("#photo-preview");host.replaceChildren();Array.from(photoInput.files||[]).slice(0,3).forEach(file=>{const img=document.createElement("img");img.className="file-preview";img.style.display="block";img.alt="নির্বাচিত ছবির পূর্বরূপ";img.src=URL.createObjectURL(file);host.appendChild(img);});});
form.addEventListener("submit",async event=>{
 event.preventDefault();if(!currentUser){message("প্রথমে সদস্য অ্যাকাউন্টে লগইন করুন।","error");return;}
 if(!form.reportValidity())return;
 const data=fields();delete data.photos;
 try{
  submitButton.disabled=true;submitButton.textContent="আবেদন জমা হচ্ছে…";message("আপনার তথ্য নিরাপদে পাঠানো হচ্ছে…","");
  if(form.dataset.type==="program"){
   const files=Array.from(photoInput.files||[]);
   if(files.length<1||files.length>3)throw new Error("১ থেকে ৩টি ছবি নির্বাচন করুন।");
   for(const file of files){if(!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size>2*1024*1024)throw new Error("প্রতিটি ছবি JPG, PNG বা WebP এবং ২ MB-এর মধ্যে হতে হবে।");}
   data.photos=await Promise.all(files.map(fileData));
  }
  const token=await currentUser.getIdToken();
  const action={event:"submitEventRegistration",volunteer:"submitVolunteerApplication",program:"submitProgramReport"}[form.dataset.type];
  const response=await fetch(CENTRAL_ADMIN_API_URL,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,args:[token,data]})});
  const payload=await response.json();if(!response.ok||!payload.ok)throw new Error(payload.message||"আবেদন জমা দেওয়া যায়নি।");
  const ref=payload.data&&payload.data.reference?payload.data.reference:"";
  message("আপনার আবেদন সফলভাবে জমা হয়েছে। রেফারেন্স নম্বর: "+ref+"। ট্রাস্টের দায়িত্বপ্রাপ্ত ব্যক্তিরা যাচাই করে প্রয়োজনীয় যোগাযোগ করবেন।","success");
  form.reset();if(photoInput)document.querySelector("#photo-preview").replaceChildren();const email=document.querySelector("#email");if(email)email.value=currentUser.email||"";
 }catch(error){message(error.message||"আবেদন জমা দেওয়া যায়নি। আবার চেষ্টা করুন।","error");}
 finally{submitButton.disabled=false;submitButton.textContent="আবেদন জমা দিন";}
});