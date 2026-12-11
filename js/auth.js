/* EmailJS OTP + Supabase Auth. Never place a Supabase secret/service-role key in this file. */
const SUPABASE_URL="https://qlavjubddlihifeenhyw.supabase.co";
const SUPABASE_PUBLISHABLE_KEY="sb_publishable_cIyLlR7QDFk7pc6DeRWkjg_m6BlCK-Q";
const OTP_ENDPOINT=SUPABASE_URL+"/functions/v1/email-otp";
const authClient=window.supabase?.createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
let pendingSignup=null,pendingSignupEmail="",pendingRecoveryEmail="",pendingSellerAfterLogin=false,renderAuthUser=()=>{};
const authPanels=["loginPanel","signupPanel","verifyPanel","forgotPanel","resetPanel"];
function authFeedback(message,isError=false){const el=document.getElementById("authFeedback");el.textContent=message;el.classList.toggle("error",isError);}
function authPanel(name){authPanels.forEach(id=>document.getElementById(id).hidden=id!==name);authFeedback("");}
function openAuth(){document.getElementById("authModal").classList.add("open");document.getElementById("authModal").setAttribute("aria-hidden","false");}
function closeAuth(){document.getElementById("authModal").classList.remove("open");document.getElementById("authModal").setAttribute("aria-hidden","true");}
function setAuthBusy(form,busy){const button=form.querySelector('button[type="submit"]');if(button){button.disabled=busy;button.dataset.originalText??=button.textContent;button.textContent=busy?"Please wait…":button.dataset.originalText;}}
function emailValue(form){return form.elements.email.value.trim().toLowerCase();}
function errorText(error){return error?.message||"Something went wrong. Please try again.";}
async function otpRequest(action,payload={}){const response=await fetch(OTP_ENDPOINT,{method:"POST",headers:{"Content-Type":"application/json","apikey":SUPABASE_PUBLISHABLE_KEY},body:JSON.stringify({action,...payload})});let data={};try{data=await response.json();}catch{}if(!response.ok||data.error)throw new Error(data.error||"OTP service is unavailable. Please try again.");return data;}
async function performLogout(){
 if(!authClient)return;
 const {error}=await authClient.auth.signOut();
 if(error){authFeedback(errorText(error),true);return;}
 renderAuthUser(null);
 const seller=document.getElementById("sellerPanel");
 const account=document.getElementById("signedInPanel");account.hidden=true;account.classList.remove("account-screen-open","account-menu-open");account.setAttribute("aria-hidden","true");document.body.classList.remove("account-screen-active");
 seller.classList.remove("seller-screen-open","seller-menu-open");seller.removeAttribute("style");seller.hidden=true;seller.setAttribute("aria-hidden","true");
 document.body.classList.remove("seller-screen-active");
 closeAuth();
 authPanel("loginPanel");
}
function setMobileNavActive(key){document.querySelectorAll('.mobile-bottom-nav a,.mobile-bottom-nav button').forEach(el=>{const active=(el.tagName==='A'&&el.getAttribute('href')==='#'+key)||(key==='account'&&el.id==='mobileAccountButton')||(key==='seller'&&el.id==='mobileSellButton');el.classList.toggle('active',active);if(active)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');});document.querySelectorAll('.account-fixed-bottom-nav [data-account-bottom]').forEach(el=>{const active=el.dataset.accountBottom===key;el.classList.toggle('active',active);if(active)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');});}

function googleProfileDetails(user){
 const metadata=user?.user_metadata||{};
 const identity=(user?.identities||[]).find(item=>item.provider==="google")?.identity_data||{};
 const google=user?.app_metadata?.provider==="google"||(user?.app_metadata?.providers||[]).includes("google")||(user?.identities||[]).some(item=>item.provider==="google");
 const name=String(metadata.full_name||metadata.name||identity.full_name||identity.name||[identity.given_name,identity.family_name].filter(Boolean).join(" ")||user?.email?.split("@")[0]||"Reader").trim().slice(0,80)||"Reader";
 let avatar=google?(metadata.avatar_url||metadata.picture||identity.avatar_url||identity.picture||identity.photo_url||""):"";
 try{const parsed=new URL(avatar);if(parsed.protocol!=="https:"||!/(^|\.)googleusercontent\.com$/i.test(parsed.hostname))avatar="";else avatar=parsed.href;}catch{avatar="";}
 return {name,avatar,google};
}
const PRESET_AVATARS=[["Reader Boy",1],["Reader Girl",2],["Scholar",3],["Writer",4],["Student",5],["Creator",6],["Thinker",7],["Artist",8],["Mentor",9],["Learner",10],["Explorer",11],["Author",12]].map(([label,id])=>({id,label}));
function presetAvatarMarkup(id){const n=Number(id);return Number.isInteger(n)&&n>=1&&n<=12?'<span class="preset-face avatar-'+String(n).padStart(2,"0")+'" aria-hidden="true"></span>':"";}
function setAvatarElement(element,name,avatarUrl,showPhoto=true,avatarId=null){if(!element)return;const initial=String(name||"R").trim().charAt(0).toUpperCase()||"R";element.replaceChildren();element.textContent=initial;if(!showPhoto&&avatarId!==null&&avatarId!==undefined&&PRESET_AVATARS.some(x=>x.id===Number(avatarId))){element.innerHTML=presetAvatarMarkup(avatarId);element.classList.add("has-preset-avatar");return;}element.classList.remove("has-preset-avatar");if(!showPhoto||!avatarUrl)return;const image=document.createElement("img");image.src=avatarUrl;image.alt="";image.referrerPolicy="no-referrer";image.loading="lazy";image.decoding="async";image.className="google-profile-image";image.setAttribute("aria-hidden","true");image.addEventListener("error",()=>{image.remove();element.textContent=initial;},{once:true});element.textContent="";element.appendChild(image);}
function presetAvatarMarkup(id){return '<span class="preset-face '+id+'" aria-hidden="true"></span>';}
function setAvatarElement(element,name,avatarUrl,showPhoto=true,presetId=null){if(!element)return;const initial=String(name||"R").trim().charAt(0).toUpperCase()||"R";element.replaceChildren();element.textContent=initial;if(!showPhoto&&presetId&&PRESET_AVATARS.some(x=>x.id===presetId)){element.innerHTML=presetAvatarMarkup(presetId);element.classList.add("has-preset-avatar");return;}element.classList.remove("has-preset-avatar");if(!showPhoto||!avatarUrl)return;const image=document.createElement("img");image.src=avatarUrl;image.alt="";image.referrerPolicy="no-referrer";image.loading="lazy";image.decoding="async";image.className="google-profile-image";image.setAttribute("aria-hidden","true");image.addEventListener("error",()=>{image.remove();element.textContent=initial;},{once:true});element.textContent="";element.appendChild(image);}
async function syncKnowledgePublicProfile(user,showPhotoOverride){if(!authClient||!user?.id)return;const details=googleProfileDetails(user),show=typeof showPhotoOverride==="boolean"?showPhotoOverride:user.user_metadata?.show_google_avatar!==false,avatarId=show?null:Number(user.user_metadata?.avatar_id)||null;const row={user_id:user.id,display_name:details.name,avatar_url:show&&details.google?details.avatar:null,show_google_avatar:show,avatar_id:avatarId,updated_at:new Date().toISOString()};const {error}=await authClient.from("knowledge_public_profiles").upsert(row,{onConflict:"user_id"});if(error)console.warn("Community profile sync skipped:",error.message);}
window.EbookAuth={
 open:async()=>{if(!authClient){openAuth();authPanel("loginPanel");authFeedback("Login service is unavailable. Refresh and try again.",true);return;}try{const {data,error}=await authClient.auth.getSession();if(error)throw error;const user=data.session?.user;if(!user){openAuth();document.getElementById("authGuest").hidden=false;authPanel("loginPanel");return;}renderAuthUser(user);const account=document.getElementById("signedInPanel"),seller=document.getElementById("sellerPanel");seller.hidden=true;seller.classList.remove("seller-screen-open","seller-menu-open");document.body.classList.remove("seller-screen-active");closeAuth();document.getElementById("authModal")?.classList.remove("open");account.hidden=false;account.classList.add("account-screen-open");account.setAttribute("aria-hidden","false");document.body.classList.remove("community-screen-active");document.body.classList.add("account-screen-active");setMobileNavActive("account");window.dispatchEvent(new Event("ebook:account-open"));}catch(error){openAuth();authPanel("loginPanel");authFeedback("Could not open your Account: "+errorText(error),true);}},
 openSeller:async()=>{
  const seller=document.getElementById("sellerPanel"),account=document.getElementById("signedInPanel"),menu=document.getElementById("sellerMenuToggle");
  if(!seller||!account){console.error("Seller panel markup is missing.");openAuth();authPanel("loginPanel");authFeedback("Seller Dashboard markup is missing. Please reload the page.",true);return;}
  // Use the stylesheet for fullscreen layout. Avoid persistent inline !important styles:
  // those can override the hidden attribute and leave a blank overlay after navigation.
  seller.removeAttribute("style");
  // Detach the Seller workspace from any transformed/hidden account wrapper. A parent
  // stacking context can otherwise keep the fixed dashboard behind the Home page.
  if(seller.parentElement!==document.body)document.body.appendChild(seller);
  seller.hidden=false;seller.removeAttribute("hidden");seller.setAttribute("aria-hidden","false");
  seller.classList.add("seller-screen-open");seller.classList.remove("seller-menu-open");
  seller.scrollTop=0;window.scrollTo({top:0,behavior:"instant"});
  account.hidden=true;account.classList.remove("account-screen-open","account-menu-open");account.setAttribute("aria-hidden","true");
  menu?.setAttribute("aria-expanded","false");
  document.body.classList.remove("account-screen-active","community-screen-active");document.body.classList.add("seller-screen-active");setMobileNavActive("seller");
  const greeting=document.getElementById("sellerGreeting"),status=document.getElementById("sellerStatus");
  if(greeting)greeting.textContent="Opening your Seller Dashboard…";
  if(status)status.textContent="Opening workspace";
  // Activate the Overview and start the seller workspace immediately. Do not wait
  // for getSession() to resolve before rendering the dashboard on slower mobile networks.
  document.querySelector('#sellerPanel [data-seller-jump="sellerOverview"]')?.click();
  window.dispatchEvent(new Event("ebook:seller-open"));
  if(!authClient){
   if(greeting)greeting.textContent="Seller Dashboard opened. Login service could not load.";
   if(status)status.textContent="Login service unavailable";
   console.error("Seller Studio opened without Supabase auth client.");
   return;
  }
  closeAuth();
  try{
   const sessionResult=await Promise.race([authClient.auth.getSession(),new Promise((_,reject)=>setTimeout(()=>reject(new Error("Login check timed out. Check your connection and try again.")),7000))]);
   const {data,error}=sessionResult;if(error)throw error;const user=data.session?.user;
   if(!user){
    if(greeting)greeting.textContent="Sign in to continue to your Seller Dashboard.";
    if(status)status.textContent="Login required";
    pendingSellerAfterLogin=true;openAuth();document.getElementById("authGuest").hidden=false;authPanel("loginPanel");
    authFeedback("Please sign in. Your Seller Dashboard will remain selected and open automatically after login.");
    return;
   }
   renderAuthUser(user);if(greeting)greeting.textContent="Seller Dashboard is ready.";if(status)status.textContent="Workspace";
  }catch(error){
   console.error("Seller session check failed:",error);
   if(greeting)greeting.textContent="Seller Dashboard is open, but the login check failed: "+errorText(error);
   if(status)status.textContent="Connection issue";
  }
 },
 close:closeAuth,getClient:()=>authClient};
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initAuth,{once:true});else initAuth();
document.addEventListener("click",event=>{
 const button=event.target.closest("#mobileSellButton");if(!button)return;
 event.preventDefault();event.stopPropagation();event.stopImmediatePropagation();
 const open=window.EbookAuth?.openSeller;
 if(typeof open==="function"){Promise.resolve(open()).catch(error=>{console.error("Seller Dashboard could not open:",error);const panel=document.getElementById("sellerPanel");if(panel){panel.hidden=false;panel.classList.add("seller-screen-open");panel.setAttribute("aria-hidden","false");document.body.classList.add("seller-screen-active");}authFeedback("Seller Dashboard could not open: "+errorText(error),true);});}
 else{console.error("Seller navigation is not initialized yet.");openAuth();authPanel("loginPanel");authFeedback("Seller Studio is still loading. Refresh the page and try again.",true);}
},true);
document.addEventListener("click",event=>{
 const target=event.target;
 const trigger=target.closest("#topAuthButton,#sidebarAccount,#mobileAccountButton,[data-seller-global=account],[data-account-open]");
 if(!trigger)return;
 event.preventDefault();event.stopImmediatePropagation();
 if(window.EbookAuth&&window.EbookAuth.open)window.EbookAuth.open();
},true);
