import { auth } from "./firebase-config.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
const nameNode=document.querySelector("#welcome-name");
const emailNode=document.querySelector("#member-email");
const logoutButton=document.querySelector("#logout");
onAuthStateChanged(auth,(user)=>{
  if(!user){ location.replace("login.html?next=member-home.html"); return; }
  nameNode.textContent="স্বাগতম, "+(user.displayName||"সদস্য");
  emailNode.textContent=user.email||"সদস্য অ্যাকাউন্ট";
});
logoutButton.addEventListener("click",async()=>{
  logoutButton.disabled=true;
  try{await signOut(auth);location.replace("index.html");}
  catch(error){emailNode.textContent="লগআউট করা যায়নি: "+(error.message||"আবার চেষ্টা করুন");logoutButton.disabled=false;}
});