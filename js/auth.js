/* EmailJS OTP + Supabase Auth. Never place a Supabase secret/service-role key in this file. */
/* Resolve public assets from the deployed app root, including /account/ entry URLs. */
const EBOOK_AUTH_ASSET_ROOT = new URL("../", document.currentScript?.src || document.baseURI);
const SUPABASE_URL="https://qlavjubddlihifeenhyw.supabase.co";
const SUPABASE_PUBLISHABLE_KEY="sb_publishable_cIyLlR7QDFk7pc6DeRWkjg_m6BlCK-Q";
const OTP_ENDPOINT=SUPABASE_URL+"/functions/v1/email-otp";
const authClient=window.supabase?.createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
let pendingSignup=null,pendingSignupEmail="",pendingSignupTicket="",pendingRecoveryEmail="",pendingSellerAfterLogin=false,renderAuthUser=()=>{},signupOtpTimer=null,resetOtpTimer=null,authSuccessLockUntil=0;
const authPanels=["loginPanel","signupPanel","verifyPanel","signupPasswordPanel","forgotPanel","resetPanel"];
function authFeedback(message,isError=false){const el=document.getElementById("authFeedback");if(!el)return;el.textContent=message;el.classList.toggle("error",isError);}
function accountFeedback(id,message,isError=false){const el=document.getElementById(id);if(!el)return;el.textContent=message;el.classList.toggle("is-error",isError);el.classList.toggle("is-success",!isError);}
function authPanel(name){authPanels.forEach(id=>document.getElementById(id).hidden=id!==name);authFeedback("");}
function openAuth(){if(Date.now()<authSuccessLockUntil)return;const modal=document.getElementById("authModal");if(!modal)return;modal.hidden=false;modal.style.display="";modal.classList.add("open");modal.setAttribute("aria-hidden","false");}
function closeAuth(){const modal=document.getElementById("authModal");if(modal){modal.classList.remove("open");modal.setAttribute("aria-hidden","true");modal.hidden=true;modal.style.display="none";}document.querySelectorAll(".auth-backdrop,.auth-modal").forEach(node=>{node.classList.remove("open");node.setAttribute("aria-hidden","true");node.hidden=true;node.style.display="none";});document.querySelectorAll("#authSuccessOverlay,.auth-success-overlay").forEach(node=>node.remove());}
function setAuthBusy(form,busy){const button=form.querySelector('button[type="submit"]');if(button){button.disabled=busy;button.dataset.originalText??=button.textContent;button.textContent=busy?"Please wait…":button.dataset.originalText;}}
function initOtpBoxes(){
 document.querySelectorAll("[data-otp-boxes]").forEach(group=>{
  if(group.dataset.ready)return;
  const hidden=document.getElementById(group.dataset.otpHidden);
  if(!hidden)return;
  group.dataset.ready="1";
  group.classList.add("liquid-otp");
  group.innerHTML='<canvas class="liquid-otp-canvas" aria-hidden="true"></canvas><input class="liquid-otp-input" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" aria-label="Enter your 6-digit verification code">';
  for(let i=0;i<6;i++){const slot=document.createElement("div");slot.className="liquid-otp-slot input-pill";slot.innerHTML="<span></span>";group.appendChild(slot);}
  const orbit=document.createElement("div");orbit.className="otp-orbit-loader";orbit.setAttribute("aria-hidden","true");orbit.innerHTML='<span class="otp-orbit-ring"></span><span class="otp-orbit-ring ring-two"></span><span class="otp-orbit-node"></span><span class="loading-core"><i></i></span>';group.appendChild(orbit);
  const input=group.querySelector(".liquid-otp-input"),canvas=group.querySelector("canvas"),ctx=canvas.getContext("2d"),slots=[...group.querySelectorAll(".liquid-otp-slot")];
  let value="",points=[],ripples=[],frame=0,raf=0;
  function resize(){
   const r=group.getBoundingClientRect(),d=Math.max(1,window.devicePixelRatio||1);
   if(!r.width||!r.height)return;
   canvas.width=Math.round(r.width*d);canvas.height=Math.round(r.height*d);
   canvas.style.width=r.width+"px";canvas.style.height=r.height+"px";
   ctx.setTransform(d,0,0,d,0,0);
   points=slots.map(slot=>{const b=slot.getBoundingClientRect();return{x:b.left+b.width/2-r.left,y:b.top+b.height/2-r.top};});
  }
  function draw(){
   if(!group.isConnected){cancelAnimationFrame(raf);return;}
   const d=Math.max(1,window.devicePixelRatio||1),r=group.getBoundingClientRect();
   ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,r.width,r.height);
   const pts=points.slice(0,value.length);
   if(pts.length>1){
    ctx.beginPath();ctx.moveTo(pts[0].x,pts[0].y);
    for(let i=1;i<pts.length;i++){const p=pts[i],q=pts[i-1];ctx.quadraticCurveTo((q.x+p.x)/2,(q.y+p.y)/2,p.x,p.y);}
    ctx.lineWidth=3;ctx.lineCap="round";ctx.strokeStyle="rgba(220,193,139,.65)";ctx.shadowColor="#d4b574";ctx.shadowBlur=18;ctx.stroke();
    ctx.shadowBlur=0;ctx.lineWidth=1;ctx.strokeStyle="#fff8df";ctx.stroke();
   }
   pts.forEach(p=>{ctx.beginPath();ctx.arc(p.x,p.y,3,0,Math.PI*2);ctx.fillStyle="#e8d4a7";ctx.shadowColor="#e4c27a";ctx.shadowBlur=16;ctx.fill();ctx.shadowBlur=0;});
   ripples=ripples.filter(x=>x.t<1);
   ripples.forEach(x=>{x.t+=.035;const p=points[Math.min(x.i,points.length-1)];if(!p)return;ctx.beginPath();ctx.arc(p.x,p.y,5+x.t*24,0,Math.PI*2);ctx.strokeStyle="rgba(220,193,139,"+((1-x.t)*.5)+")";ctx.lineWidth=1.5;ctx.stroke();});
   raf=requestAnimationFrame(draw);
  }
  function sync(){
   const next=input.value.replace(/\D/g,"").slice(0,6);
   input.value=next;value=next;hidden.value=value;
   slots.forEach((slot,i)=>{slot.classList.toggle("filled",!!value[i]);slot.classList.toggle("active",i===value.length&&value.length<6);slot.querySelector("span").textContent=value[i]||"";});
   if(value.length)ripples.push({i:value.length-1,t:0});
   const hint=group.parentElement.querySelector(".auth-otp-hint");
   if(hint){hint.textContent=value.length===6?"Code entered. Select Verify to continue.":"Enter the 6-digit code sent to your Gmail.";hint.classList.remove("success","error");}
  }
  function clear(){input.value="";hidden.value="";value="";ripples=[];group.classList.remove("is-verifying","is-verified","is-invalid","shake");sync();input.focus();}
  input.addEventListener("input",sync);
  input.addEventListener("paste",event=>{const pasted=(event.clipboardData||window.clipboardData).getData("text").replace(/\D/g,"").slice(0,6);if(pasted){event.preventDefault();input.value=pasted;sync();}});
  group.addEventListener("click",()=>input.focus());
  window.addEventListener("resize",resize,{passive:true});
  if("ResizeObserver" in window){const observer=new ResizeObserver(resize);observer.observe(group);}
  group._clearLiquidOtp=clear;group._setOtpState=state=>{group.classList.remove("is-verifying","is-verified","is-invalid","shake");if(state)group.classList.add(state);};
  resize();draw();
 });
}
function clearOtpBoxes(id){const group=document.querySelector('[data-otp-hidden="'+id+'"]');if(!group)return;if(group._clearLiquidOtp){group._clearLiquidOtp();return;}const hidden=document.getElementById(id);if(hidden)hidden.value="";}
function startSignupOtpTimer(seconds=300,resendAfter=60){clearInterval(signupOtpTimer);const timer=document.getElementById("signupOtpTimer"),resend=document.getElementById("resendSignup");let left=seconds,wait=resendAfter;resend.disabled=true;const tick=()=>{if(timer)timer.textContent="Code expires in "+String(Math.floor(left/60)).padStart(2,"0")+":"+String(left%60).padStart(2,"0");if(resend)resend.textContent=wait>0?"Resend in "+wait+"s":"Resend OTP";if(wait>0)wait--;else if(resend)resend.disabled=false;if(left>0)left--;else{clearInterval(signupOtpTimer);if(timer)timer.textContent="Code expired · request a new OTP";}};tick();signupOtpTimer=setInterval(tick,1000);}
function startResetOtpTimer(seconds=300,resendAfter=60){clearInterval(resetOtpTimer);const timer=document.getElementById("resetOtpTimer"),resend=document.getElementById("resendReset");let left=seconds,wait=resendAfter;resend.disabled=true;const tick=()=>{if(timer)timer.textContent="Code expires in "+String(Math.floor(left/60)).padStart(2,"0")+":"+String(left%60).padStart(2,"0");if(resend)resend.textContent=wait>0?"Resend in "+wait+"s":"Resend code";if(wait>0)wait--;else if(resend)resend.disabled=false;if(left>0)left--;else{clearInterval(resetOtpTimer);if(timer)timer.textContent="Code expired · request a new OTP";}};tick();resetOtpTimer=setInterval(tick,1000);}
function emailValue(form){return form.elements.email.value.trim().toLowerCase();}
function errorText(error){return error?.message||"Something went wrong. Please try again.";}
function accountRouteRequested(){return window.location.hash==="#account"||new URLSearchParams(window.location.search).get("view")==="account"||/\/account\/?$/.test(window.location.pathname);}
async function otpRequest(action,payload={}){const response=await fetch(OTP_ENDPOINT,{method:"POST",headers:{"Content-Type":"application/json","apikey":SUPABASE_PUBLISHABLE_KEY},body:JSON.stringify({action,...payload})});let data={};try{data=await response.json();}catch{}if(!response.ok||data.error){const error=new Error(data.error||"OTP service is unavailable. Please try again.");error.code=data.code||"";throw error;}return data;}
function playAuthNoticeChime(){
 try{
  const AudioContext=window.AudioContext||window.webkitAudioContext;
  if(!AudioContext)return;
  const ctx=new AudioContext();
  const master=ctx.createGain();master.gain.setValueAtTime(.0001,ctx.currentTime);master.gain.exponentialRampToValueAtTime(.045,ctx.currentTime+.025);master.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+.48);master.connect(ctx.destination);
  [659.25,830.61].forEach((frequency,index)=>{const oscillator=ctx.createOscillator(),gain=ctx.createGain(),start=ctx.currentTime+index*.075;oscillator.type="sine";oscillator.frequency.setValueAtTime(frequency,start);gain.gain.setValueAtTime(.0001,start);gain.gain.exponentialRampToValueAtTime(index ? 0.24 : 0.38,start+.025);gain.gain.exponentialRampToValueAtTime(.0001,start+.42);oscillator.connect(gain);gain.connect(master);oscillator.start(start);oscillator.stop(start+.46);});
  setTimeout(()=>ctx.close().catch(()=>{}),700);
 }catch(_){}
}
function showStatusCard(title,message,kind="success",duration=2000){
 // Prevent duplicate auth notices when multiple UI flows report the same session transition.
 if(kind==="login"||kind==="logout"){
  const now=Date.now();
  if(now-(window.__ebookLastAuthNoticeAt||0)<2500)return;
  window.__ebookLastAuthNoticeAt=now;
  const legacyToast=document.getElementById("toast");
  if(legacyToast){legacyToast.classList.remove("show");legacyToast.setAttribute("aria-hidden","true");}
 }
 // On auth success, close every legacy auth sheet before showing the single animated status card.
 if(kind==="login"||kind==="logout")authSuccessLockUntil=Date.now()+duration+500;
 closeAuth();
 document.querySelectorAll(".auth-backdrop,.auth-modal").forEach(node=>{node.classList.remove("open");node.hidden=true;node.setAttribute("aria-hidden","true");node.style.display="none";});
 document.querySelectorAll("#authSuccessOverlay,.auth-success-overlay").forEach(node=>node.remove());
 document.querySelectorAll(".ebook-status-overlay").forEach(existing=>existing.remove());
 const overlay=document.createElement("div");
 overlay.className="ebook-status-overlay";
 const isLogout=kind==="logout",isLogin=kind==="login",isError=kind==="error";
 const icon=isLogout
  ?'<svg viewBox="0 0 64 64" aria-hidden="true"><path class="status-shield" d="M32 5 51 12v15c0 14-8 24-19 31C21 51 13 41 13 27V12L32 5Z"/><path class="status-lock" d="M24 29v-5a8 8 0 0 1 16 0v5M21 29h22v17H21z"/><path class="status-lock" d="M32 36v4"/></svg>'
  :isLogin?'<svg viewBox="0 0 64 64" aria-hidden="true"><circle class="status-check-ring" cx="32" cy="32" r="25"/><path class="status-check-path" d="m19 33 9 9 18-20"/></svg>'
  :'<span class="status-error-mark">!</span>';
 overlay.innerHTML='<section class="ebook-status-card '+(isLogout?"is-logout":"")+' '+(isLogin?"is-login":"")+' '+(isError?"is-error":"")+'" role="status" aria-live="polite"><div class="ebook-status-icon"><span class="status-ripple"></span><span class="status-art">'+icon+'</span><i class="status-spark status-spark-one"></i><i class="status-spark status-spark-two"></i></div><h3></h3><p></p><div class="ebook-status-progress" aria-hidden="true"><span></span></div></section>';
 overlay.querySelector("h3").textContent=title;overlay.querySelector("p").textContent=message;
 document.body.appendChild(overlay);playAuthNoticeChime();
 const card=overlay.querySelector(".ebook-status-card"),bar=overlay.querySelector(".ebook-status-progress span");
 card.style.setProperty("--status-duration",duration+"ms");bar.style.animationDuration=duration+"ms";
 const closeTimer=setTimeout(()=>{overlay.classList.add("is-leaving");setTimeout(()=>overlay.remove(),260);},duration);
 overlay.addEventListener("click",()=>{clearTimeout(closeTimer);overlay.classList.add("is-leaving");setTimeout(()=>overlay.remove(),260);},{once:true});
}
function showLoginRequiredCard(){
 showStatusCard("Login required","You are logged out. Please log in to continue.","error",1500);
 openAuth();authPanel("loginPanel");document.getElementById("authGuest").hidden=false;
}
async function performLogout(){
 if(!authClient)return;
 const {error}=await authClient.auth.signOut();
 if(error){authFeedback(errorText(error),true);return;}
 window.dispatchEvent(new Event("ebook:seller-session-reset"));try{sessionStorage.clear();}catch(_e){}try{for(const key of Object.keys(localStorage)){if(/seller|profile|wallet|account|ebook-shop-custom-avatar/i.test(key))localStorage.removeItem(key);}}catch(_e){}
 renderAuthUser(null);
 window.dispatchEvent(new Event("ebook:close-sidebar"));
 const seller=document.getElementById("sellerPanel"),account=document.getElementById("signedInPanel");
 if(account){account.hidden=true;account.classList.remove("account-screen-open","account-menu-open");account.setAttribute("aria-hidden","true");}
 if(seller){seller.classList.remove("seller-screen-open","seller-menu-open");seller.removeAttribute("style");seller.hidden=true;seller.setAttribute("aria-hidden","true");}
 document.body.classList.remove("account-screen-active","seller-screen-active","community-screen-active");
 document.body.dataset.appView="home";
 history.replaceState({ebookView:"home"},"",new URL("./",document.baseURI).pathname);
 setMobileNavActive("home");
 window.EbookNavigate?.("home",{history:false,scroll:false});
 closeAuth();authPanel("loginPanel");
 showStatusCard("Logged Out Successfully","Your session is safely closed.","logout",2000);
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
function presetAvatarUrl(id){const n=Number(id);return Number.isInteger(n)&&n>=1&&n<=12 ? new URL("avatar"+n+".png?v=20261225",EBOOK_AUTH_ASSET_ROOT).href : "";}
function presetAvatarMarkup(id){const src=presetAvatarUrl(id);return src?'<img class="preset-human-avatar" src="'+src+'" alt="" loading="lazy" decoding="async" onerror="this.onerror=null;this.replaceWith(document.createTextNode((document.getElementById(\'dashboardName\')?.textContent||\'R\').trim().charAt(0).toUpperCase()||\'R\'))">':"";}
function setAvatarElement(element,name,avatarUrl,showPhoto=true,avatarId=null){if(!element)return;const initial=String(name||"R").trim().charAt(0).toUpperCase()||"R";element.replaceChildren();element.textContent=initial;element.classList.remove("has-preset-avatar");if(!showPhoto&&avatarId!==null&&avatarId!==undefined&&PRESET_AVATARS.some(x=>x.id===Number(avatarId))){element.innerHTML=presetAvatarMarkup(avatarId);element.classList.add("has-preset-avatar");return;}if(!showPhoto||!avatarUrl)return;const image=document.createElement("img");image.src=avatarUrl;image.alt="";image.referrerPolicy="no-referrer";image.loading="lazy";image.decoding="async";image.className="google-profile-image";image.setAttribute("aria-hidden","true");image.addEventListener("error",()=>{image.remove();element.textContent=initial;},{once:true});element.textContent="";element.appendChild(image);}
async function syncKnowledgePublicProfile(user,showPhotoOverride){if(!authClient||!user?.id)return;const details=googleProfileDetails(user),show=typeof showPhotoOverride==="boolean"?showPhotoOverride:(details.google&&user.user_metadata?.show_google_avatar!==false),avatarId=show?null:(Number(user.user_metadata?.avatar_id)||1);const row={user_id:user.id,display_name:details.name,avatar_url:show&&details.google?details.avatar:null,show_google_avatar:show,avatar_id:avatarId,updated_at:new Date().toISOString()};const {error}=await authClient.from("knowledge_public_profiles").upsert(row,{onConflict:"user_id"});if(error)console.warn("Community profile sync skipped:",error.message);}

let signupReferralState={code:"",valid:false};
async function validateSignupReferral(input){const code=String(input.value||"").trim().toUpperCase(),status=document.getElementById("signupReferralStatus");signupReferralState={code:"",valid:false};if(!code){status.textContent="";status.dataset.state="neutral";return true;}status.textContent="Checking referral ID…";status.dataset.state="checking";try{const result=await otpRequest("validate_referral_code",{referralCode:code});if(input.value.trim().toUpperCase()!==code)return false;if(!result.valid){status.textContent="✕ Invalid Referral Code";status.dataset.state="invalid";return false;}signupReferralState={code,valid:true};const ownerName=String(result.referrerName||"Referral partner").trim().slice(0,80);status.textContent="✓ Valid referral · Invited by "+ownerName;status.dataset.state="valid";return true;}catch(error){if(input.value.trim().toUpperCase()!==code)return false;status.textContent="✕ Unable to validate referral code. Please try again.";status.dataset.state="invalid";return false;}}
function applyReferralFromAffiliateLink(){const params=new URLSearchParams(window.location.search);const code=String(params.get("ref")||"").trim().toUpperCase();if(!code)return;const input=document.querySelector('#signupForm [name="referralCode"]');if(!input)return;input.value=code;input.dispatchEvent(new Event("input",{bubbles:true}));}
const accountSectionMap={dashboard:"dashboardSection",notifications:"notificationsSection",purchases:"purchasesSection",highlights:"highlightsSection",removed:"removedSection",payments:"paymentSection",profile:"profileSection",security:"securitySection",admin:"adminSection",affiliate:"affiliateSection"};
let activeAccountSection="dashboard";const accountPageTitles={dashboard:"My Account",notifications:"Notifications",purchases:"Active Books",highlights:"Saved Highlights",removed:"Recently Removed",payments:"Payment History",profile:"My Profile",security:"Security",admin:"Admin",affiliate:"Affiliate"};window.showAccountView=function(key){if(!accountSectionMap[key])return;activeAccountSection=key;document.querySelectorAll("[data-account-tab]").forEach(x=>{const active=x.dataset.accountTab===key;x.classList.toggle("active",active);if(x.matches(".account-sidebar [data-account-tab]")){if(active)x.setAttribute("aria-current","page");else x.removeAttribute("aria-current");}});Object.entries(accountSectionMap).forEach(([name,id])=>{const el=document.getElementById(id);if(el){el.hidden=name!==key;el.setAttribute("aria-hidden",String(name!==key));}});const title=document.getElementById("accountHeaderTitle");if(title)title.textContent=accountPageTitles[key]||"My Account";const toolbar=document.getElementById("accountViewToolbar");if(toolbar)toolbar.hidden=true;const panel=document.getElementById("signedInPanel");if(panel)panel.scrollTop=0;const main=document.querySelector(".account-main");if(main)main.scrollTop=0;if(key==="affiliate")window.dispatchEvent(new Event("ebook:affiliate-open"));if(key==="notifications")window.dispatchEvent(new Event("ebook:notifications-open"));};

window.EbookNavigate=function(view,options={}){
 const allowed=["home","books","community","account","seller"];
 if(!allowed.includes(view))return;
 if((view==="community"||view==="seller")&&!window.currentEbookUser){showLoginRequiredCard();return;}
 if(view==="account"){window.EbookAuth?.open?.();return;}
 if(view==="seller"){window.EbookAuth?.openSeller?.();return;}
 const account=document.getElementById("signedInPanel"),seller=document.getElementById("sellerPanel");
 if(account){account.classList.remove("account-screen-open","account-menu-open");account.hidden=true;account.setAttribute("aria-hidden","true");}
 if(seller){seller.classList.remove("seller-screen-open","seller-menu-open");seller.hidden=true;seller.setAttribute("aria-hidden","true");}
 document.body.classList.remove("account-screen-active","seller-screen-active","community-screen-active");
 document.body.dataset.appView=view;
 document.body.classList.toggle("community-screen-active",view==="community");
 if(options.history!==false){const target=view==="home"?new URL("./",document.baseURI).pathname:"#"+view;history.pushState({ebookView:view},"",target);}
 setMobileNavActive(view);
 document.querySelectorAll(".desktop-nav a,.sidebar-links .sidebar-link[href]").forEach(link=>link.classList.toggle("active",link.getAttribute("href")==="#"+view));
 window.scrollTo({top:0,left:0,behavior:options.scroll===false?"instant":"smooth"});
 if(view==="community")window.dispatchEvent(new Event("ebook:community-open"));
};
document.addEventListener("click",event=>{
 const link=event.target.closest('a[href="#home"],a[href="#books"],a[href="#community"]');
 if(!link)return;
 event.preventDefault();event.stopImmediatePropagation();
 window.EbookNavigate(link.getAttribute("href").slice(1));
},true);
window.addEventListener("popstate",()=>{
 if(accountRouteRequested()){window.EbookNavigate("account",{history:false,scroll:false});return;}
 const route=location.hash.replace(/^#/,"")||"home";
 if(route==="account"){window.EbookNavigate("account",{history:false});return;}
 if(route==="seller"){window.EbookNavigate("seller",{history:false});return;}
 window.EbookNavigate(["home","books","community"].includes(route)?route:"home",{history:false,scroll:false});
});
let ownerAdminLoadPromise=null;
function maybeLoadOwnerAdmin(user){
 const allowed=!!user&&user.id==="5ffc77c7-7278-4ec9-9480-a9838fe3e389"&&String(user.email||"").toLowerCase()==="sboro3235@gmail.com"&&user.app_metadata?.role==="admin"&&(user.app_metadata?.owner===true||user.app_metadata?.owner==="true");
 if(!allowed||document.getElementById("owner-admin-script"))return Promise.resolve(false);
 if(ownerAdminLoadPromise)return ownerAdminLoadPromise;
 ownerAdminLoadPromise=new Promise((resolve,reject)=>{const script=document.createElement("script");script.id="owner-admin-script";script.src="/js/owner-admin.js?v=14";script.onload=()=>resolve(true);script.onerror=()=>{script.remove();ownerAdminLoadPromise=null;reject(new Error("Owner Admin Panel module could not be loaded."));};document.body.appendChild(script);});
 return ownerAdminLoadPromise;
}
function initAuth(){
 const initialRoute=location.hash.replace(/^#/,"");const firstRoute=accountRouteRequested()?"account":(["home","books","community"].includes(initialRoute)?initialRoute:"home");if(firstRoute==="home"&&location.hash)history.replaceState({ebookView:"home"},"",new URL("./",document.baseURI).pathname);window.EbookNavigate(firstRoute,{history:false,scroll:false});
 initOtpBoxes();
 document.addEventListener("click",event=>{const toggle=event.target.closest("[data-password-toggle]");if(!toggle)return;const input=toggle.parentElement.querySelector("input");if(!input)return;input.type=input.type==="password"?"text":"password";toggle.setAttribute("aria-label",input.type==="password"?"Show password":"Hide password");toggle.textContent=input.type==="password"?"◉":"◎";});

 const guest=document.getElementById("authGuest"),signed=document.getElementById("signedInPanel");
 const sellerPanel=document.getElementById("sellerPanel");
 let pendingAvatarId=null,pendingAvatarUserId=null;

 const showUser=user=>{
  const loggedIn=!!user;
  window.currentEbookUser=user||null;
  guest.hidden=loggedIn;
  const topAuth=document.getElementById("topAuthButton");
  const sidebarAccount=document.getElementById("sidebarAccount");
  const mobileAccount=document.getElementById("mobileAccountButton");
  const sidebarSeller=document.getElementById("sidebarSellBook");
  const mobileSeller=document.getElementById("mobileSellButton");
  const signedOutNotice=document.getElementById("signedOutNotice");if(signedOutNotice)signedOutNotice.hidden=loggedIn;
  if(topAuth){const label=topAuth.querySelector(".account-btn-label"),avatar=topAuth.querySelector("#topUserAvatar"),verified=topAuth.querySelector(".top-account-verified");if(label)label.textContent="Sign In / Sign Up";if(avatar)avatar.hidden=!loggedIn;if(verified)verified.hidden=!loggedIn;topAuth.classList.toggle("is-guest",!loggedIn);topAuth.classList.toggle("is-authenticated",loggedIn);topAuth.setAttribute("aria-label",loggedIn?"Open My Account Dashboard":"Sign in or register");}
  if(sidebarAccount){const label=sidebarAccount.querySelector(".sidebar-item-label");if(label)label.textContent=loggedIn?"My Account":"Login / Signup";}
  if(mobileAccount){const label=mobileAccount.querySelector(".mobile-account-label");if(label)label.textContent=loggedIn?"My Account":"My Library";mobileAccount.classList.toggle("is-guest",!loggedIn);mobileAccount.classList.toggle("is-authenticated",loggedIn);mobileAccount.setAttribute("aria-label",loggedIn?"Open My Account Dashboard":"Sign in to unlock your library");const lock=mobileAccount.querySelector(".nav-lock-indicator");if(lock)lock.hidden=loggedIn;}
  if(sidebarSeller)sidebarSeller.hidden=!loggedIn;
  if(mobileSeller)mobileSeller.hidden=false;
  if(!loggedIn){
   signed.hidden=true;signed.classList.remove("account-screen-open","account-menu-open");signed.setAttribute("aria-hidden","true");
   sellerPanel.hidden=true;sellerPanel.classList.remove("seller-screen-open","seller-menu-open");sellerPanel.removeAttribute("style");sellerPanel.setAttribute("aria-hidden","true");
   const admin=document.getElementById("adminSection");if(admin){admin.hidden=true;admin.classList.remove("owner-authorized");}
   document.body.classList.remove("account-screen-active","seller-screen-active");
   document.getElementById("sidebarUserName").textContent="Welcome";
   document.getElementById("sidebarUserEmail").textContent="Explore your library";
   const sidebarInitial=document.getElementById("sidebarUserInitial");if(sidebarInitial){sidebarInitial.innerHTML='<svg class="guest-avatar-symbol" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"></circle><path d="M4.5 21a7.5 7.5 0 0 1 15 0"></path></svg>';sidebarInitial.classList.add("is-guest-avatar");}
   document.getElementById("sidebarSignOut").hidden=true;
   const adminTab=document.getElementById("adminAccountTab");if(adminTab)adminTab.hidden=true;
   return;
  }
  const details=googleProfileDetails(user);
  const name=details.name;
  const showGooglePhoto=details.google&&user.user_metadata?.show_google_avatar!==false;
  if(pendingAvatarUserId!==user.id){pendingAvatarUserId=user.id;pendingAvatarId=Number(user.user_metadata?.avatar_id)||1;}
  const selectedAvatarId=showGooglePhoto?null:(pendingAvatarId??(Number(user.user_metadata?.avatar_id)||1));
  syncKnowledgePublicProfile(user).catch(error=>console.warn("Community profile sync skipped:",error));
  const avatarUrl=showGooglePhoto&&details.google?details.avatar:"";const topAvatar=document.getElementById("topUserAvatar");if(topAvatar)setAvatarElement(topAvatar,name,avatarUrl,showGooglePhoto,selectedAvatarId);
  const isOwner=user.id==="5ffc77c7-7278-4ec9-9480-a9838fe3e389"&&String(user.email||"").toLowerCase()==="sboro3235@gmail.com"&&user.app_metadata?.role==="admin"&&(user.app_metadata?.owner===true||user.app_metadata?.owner==="true");
  const adminTab=document.getElementById("adminAccountTab");if(adminTab)adminTab.hidden=!isOwner;
  document.getElementById("accountName").textContent=name;
  const dashboardName=document.getElementById("dashboardName");if(dashboardName)dashboardName.textContent=name.split(" ")[0];
  document.getElementById("accountEmail").textContent=user.email||"";
  setAvatarElement(document.getElementById("accountAvatar"),name,avatarUrl,showGooglePhoto,selectedAvatarId);
  const dashAvatar=document.getElementById("dashboardAvatar");if(dashAvatar)setAvatarElement(dashAvatar,name,avatarUrl,showGooglePhoto,selectedAvatarId);
  document.getElementById("profileFullName").value=user.user_metadata?.full_name||"";
  document.getElementById("profileEmail").value=user.email||"";
  const avatarToggle=document.getElementById("showGoogleAvatar");if(avatarToggle)avatarToggle.checked=showGooglePhoto;document.querySelectorAll("[data-preset-avatar]").forEach(button=>{const active=Number(button.dataset.presetAvatar)===selectedAvatarId;button.classList.toggle("selected",active);button.setAttribute("aria-pressed",String(active));});
  document.getElementById("sidebarUserName").textContent=name;
  document.getElementById("sidebarUserEmail").textContent=user.email||"";
  const sidebarInitial=document.getElementById("sidebarUserInitial");if(sidebarInitial)setAvatarElement(sidebarInitial,name,avatarUrl,showGooglePhoto,selectedAvatarId);
  document.getElementById("sidebarSignOut").hidden=false;
 };
 renderAuthUser=showUser;
 if(authClient){authClient.auth.getSession().then(({data})=>{const user=data.session?.user||null;showUser(user);if(user)maybeLoadOwnerAdmin(user).catch(error=>console.warn(error));});authClient.auth.onAuthStateChange((event,session)=>{showUser(session?.user||null);if(session?.user){maybeLoadOwnerAdmin(session.user).catch(error=>console.warn(error));if(event==="SIGNED_IN"||event==="TOKEN_REFRESHED")window.dispatchEvent(new Event("ebook:auth-session-ready"));}else if(event==="SIGNED_OUT"&&document.getElementById("owner-admin-script"))location.reload();});}else authFeedback("Authentication library failed to load. Refresh and try again.",true);
 document.querySelectorAll('.mobile-bottom-nav a[href="#home"],.mobile-bottom-nav a[href="#books"]').forEach(link=>link.addEventListener('click',event=>{event.preventDefault();const dest=link.getAttribute('href')==='#books'?'books':'home';const account=document.getElementById('signedInPanel'),seller=document.getElementById('sellerPanel');account?.classList.remove('account-screen-open','account-menu-open');if(account){account.hidden=true;account.setAttribute('aria-hidden','true');}seller?.classList.remove('seller-screen-open','seller-menu-open');if(seller){seller.hidden=true;seller.removeAttribute('style');seller.setAttribute('aria-hidden','true');}document.body.classList.remove('account-screen-active','seller-screen-active');setMobileNavActive(dest);document.getElementById(dest)?.scrollIntoView({behavior:'smooth',block:'start'});}));
 document.addEventListener("click",event=>{const link=event.target.closest('a[href="#community"],a[href="#home"],a[href="#books"]');if(!link)return;const destination=link.getAttribute("href").slice(1);event.preventDefault();const account=document.getElementById("signedInPanel"),seller=document.getElementById("sellerPanel");account?.classList.remove("account-screen-open","account-menu-open");if(account){account.hidden=true;account.setAttribute("aria-hidden","true");}seller?.classList.remove("seller-screen-open","seller-menu-open");if(seller){seller.hidden=true;seller.removeAttribute("style");seller.setAttribute("aria-hidden","true");}document.body.classList.remove("account-screen-active","seller-screen-active");document.body.classList.toggle("community-screen-active",destination==="community");setMobileNavActive(destination);if(destination==="community"){window.scrollTo({top:0,behavior:"smooth"});window.dispatchEvent(new Event("ebook:community-open"));}else document.getElementById(destination)?.scrollIntoView({behavior:"smooth",block:"start"});});
document.addEventListener("click",event=>{
 const target=event.target.closest("#mobileSellButton,#sidebarSellBook,a[href=\"#community\"],#knowledgeNavCreateBtn,#knowledgeShareStart,#knowledgeWriteBtn,#knowledgePublishBtn,#buyBook,.buy-btn,[data-buy],[data-buy-book]");
 if(!target||window.currentEbookUser)return;
 event.preventDefault();event.stopPropagation();event.stopImmediatePropagation();
 showLoginRequiredCard();
},true);
document.getElementById("signedOutSignIn")?.addEventListener("click",()=>{openAuth();authPanel("loginPanel");});
document.getElementById("authClose").addEventListener("click",closeAuth);
 document.getElementById("authModal").addEventListener("click",e=>{if(e.target.id==="authModal")closeAuth();});
 document.querySelectorAll("[data-auth-tab]").forEach(btn=>btn.addEventListener("click",()=>{document.querySelectorAll("[data-auth-tab]").forEach(x=>x.classList.toggle("active",x===btn));authPanel(btn.dataset.authTab==="login"?"loginPanel":"signupPanel");}));
 document.getElementById("forgotOpen").addEventListener("click",()=>authPanel("forgotPanel"));
 document.getElementById("backToLogin").addEventListener("click",()=>authPanel("loginPanel"));
 document.getElementById("signupForm").addEventListener("submit",async e=>{e.preventDefault();const f=e.currentTarget,fullName=f.elements.fullName.value.trim(),mobile=f.elements.mobile.value.trim(),email=emailValue(f),referralCode=String(f.elements.referralCode.value||"").trim().toUpperCase(),mobileError=document.getElementById("signupMobileError"),emailConflict=document.getElementById("signupEmailConflict");mobileError.hidden=true;mobileError.textContent="";emailConflict.hidden=true;if(!/^[+()\d\s-]{7,16}$/.test(mobile)){mobileError.textContent="Please enter a valid mobile number.";mobileError.hidden=false;return;}pendingSignup={fullName,mobile,email,referralCode};setAuthBusy(f,true);try{await otpRequest("send_signup_otp",pendingSignup);pendingSignupEmail=email;clearOtpBoxes("signupToken");document.getElementById("verifyMessage").textContent="A 6-digit code has been sent to "+email+". Check your inbox and spam folder.";authPanel("verifyPanel");startSignupOtpTimer(300,60);document.querySelector('[data-otp-hidden="signupToken"] input')?.focus();}catch(err){if(err.code==="account_exists"){authFeedback("This Mobile Number / Gmail is already registered. Please login.",true);}else if(err.code==="invalid_referral"){const status=document.getElementById("signupReferralStatus");status.textContent="✕ Invalid Referral Code";status.dataset.state="invalid";authFeedback("Invalid Referral Code",true);}else authFeedback(errorText(err),true);}finally{setAuthBusy(f,false);}});
  document.getElementById("verifyForm").addEventListener("submit",async e=>{e.preventDefault();const f=e.currentTarget,otp=f.elements.token.value.trim(),otpGroup=document.querySelector('[data-otp-hidden="signupToken"]');if(!/^\d{6}$/.test(otp)){authFeedback("Enter all 6 digits of your Gmail code.",true);otpGroup?._setOtpState("is-invalid");otpGroup?.classList.add("shake");return;}setAuthBusy(f,true);otpGroup?._setOtpState("is-verifying");authFeedback("Securing your verification…");try{const verified=await otpRequest("verify_signup_otp",{email:pendingSignupEmail,otp});pendingSignupTicket=verified.ticket||"";if(!pendingSignupTicket)throw new Error("Gmail verification ticket was not received. Please try again.");otpGroup?._setOtpState("is-verified");authFeedback("Gmail verified successfully.");clearInterval(signupOtpTimer);await new Promise(resolve=>setTimeout(resolve,650));authPanel("signupPasswordPanel");}catch(err){otpGroup?._setOtpState("is-invalid");otpGroup?.classList.add("shake");authFeedback(errorText(err),true);}finally{setAuthBusy(f,false);}});

 document.getElementById("signupGoLogin").addEventListener("click",()=>{document.getElementById("signupEmailConflict").hidden=true;authPanel("loginPanel");});
 document.querySelector('#signupForm [name="mobile"]').addEventListener("input",()=>{const el=document.getElementById("signupMobileError");el.hidden=true;el.textContent="";});
 document.querySelector('#signupForm [name="email"]').addEventListener("input",()=>{document.getElementById("signupEmailConflict").hidden=true;});
 const referralInput=document.querySelector('#signupForm [name="referralCode"]');let referralTimer=0;referralInput.addEventListener("input",()=>{clearTimeout(referralTimer);signupReferralState={code:"",valid:false};const status=document.getElementById("signupReferralStatus");status.textContent=referralInput.value.trim()?"Checking referral ID…":"";status.dataset.state=referralInput.value.trim()?"checking":"neutral";if(referralInput.value.trim())referralTimer=setTimeout(()=>validateSignupReferral(referralInput),450);});referralInput.addEventListener("blur",()=>{clearTimeout(referralTimer);if(referralInput.value.trim()&&signupReferralState.code!==referralInput.value.trim().toUpperCase())validateSignupReferral(referralInput);});applyReferralFromAffiliateLink();
 document.getElementById("resendSignup").addEventListener("click",async()=>{if(!pendingSignup){authFeedback("Please start account creation again.",true);return;}const button=document.getElementById("resendSignup");button.disabled=true;try{await otpRequest("send_signup_otp",pendingSignup);clearOtpBoxes("signupToken");authFeedback("A new OTP has been sent to your Gmail.");startSignupOtpTimer(300,60);}catch(err){authFeedback(errorText(err),true);button.disabled=false;}});
 document.getElementById("backToSignup").addEventListener("click",()=>{clearInterval(signupOtpTimer);authPanel("signupPanel");});
 document.getElementById("backToVerify").addEventListener("click",()=>authPanel("verifyPanel"));
 const passwordRuleState=value=>({lower:/[a-z]/.test(value),upper:/[A-Z]/.test(value),number:/[0-9]/.test(value),length:value.length>=12,special:/[!@#$%]/.test(value)});
 const updatePasswordMeter=(input,prefix,ruleAttr,submitId)=>{
  if(!input)return;
  const value=input.value,rules=passwordRuleState(value),score=Object.values(rules).filter(Boolean).length*20;
  const panel=document.getElementById(prefix+"PasswordStrength"),percent=document.getElementById(prefix+"PasswordPercent"),bar=document.getElementById(prefix+"PasswordBar"),submit=document.getElementById(submitId);
  if(percent)percent.textContent=score+"%";if(bar)bar.style.width=score+"%";
  if(panel){panel.dataset.strength=String(score);panel.style.setProperty("--c",score<40?"#ef4444":score<80?"#f59e0b":score<100?"#eab308":"#22c55e");}
  const wrap=input.closest(".auth-input-wrap");if(wrap)wrap.style.setProperty("--c",score<40?"#ef4444":score<80?"#f59e0b":score<100?"#eab308":"#22c55e");
  Object.entries(rules).forEach(([key,ok])=>{const item=document.querySelector('['+ruleAttr+'="'+key+'"]');item?.classList.toggle("passed",ok);item?.setAttribute("aria-checked",String(ok));});
  if(submit)submit.disabled=score!==100;
  return score;
 };
 const signupPasswordInput=document.querySelector('#signupPasswordForm [name="password"]');
 signupPasswordInput?.addEventListener("input",()=>updatePasswordMeter(signupPasswordInput,"signup","data-password-rule","signupCreateAccountButton"));
 updatePasswordMeter(signupPasswordInput,"signup","data-password-rule","signupCreateAccountButton");
 const resetPasswordInput=document.querySelector('#resetForm [name="password"]');
 resetPasswordInput?.addEventListener("input",()=>updatePasswordMeter(resetPasswordInput,"reset","data-reset-password-rule","resetUpdatePasswordButton"));
 updatePasswordMeter(resetPasswordInput,"reset","data-reset-password-rule","resetUpdatePasswordButton");
 document.getElementById("signupPasswordForm").addEventListener("submit",async e=>{e.preventDefault();const f=e.currentTarget,password=f.elements.password.value;if(updatePasswordMeter(signupPasswordInput,"signup","data-password-rule","signupCreateAccountButton")!==100){authFeedback("Complete all 5 password-strength checks to reach 100%.",true);return;}if(password!==f.elements.confirmPassword.value){authFeedback("Passwords do not match.",true);return;}setAuthBusy(f,true);try{await otpRequest("create_signup_account",{email:pendingSignupEmail,password,ticket:pendingSignupTicket,referralCode:pendingSignup?.referralCode||""});if(!authClient)throw new Error("Login service did not load. Please login after refreshing.");const {error}=await authClient.auth.signInWithPassword({email:pendingSignupEmail,password});if(error)throw error;pendingSignup=null;pendingSignupTicket="";closeAuth();showStatusCard("Login Successful!","Welcome back to EBOOK LEARN.","login",2000);}catch(err){authFeedback(errorText(err),true);}finally{setAuthBusy(f,false);}});
 document.getElementById("loginForm").addEventListener("submit",async e=>{e.preventDefault();if(!authClient){authFeedback("Login service is not available. Refresh and try again.",true);return;}const f=e.currentTarget;setAuthBusy(f,true);const {error}=await authClient.auth.signInWithPassword({email:emailValue(f),password:f.elements.password.value});setAuthBusy(f,false);if(error){authFeedback(errorText(error),true);return;}authFeedback("");closeAuth();showStatusCard("Login Successful!","Welcome back to EBOOK LEARN.","login",2000);setTimeout(async()=>{if(pendingSellerAfterLogin){pendingSellerAfterLogin=false;await window.EbookAuth?.openSeller?.();}else if(accountRouteRequested()){await window.EbookAuth?.open?.();}},350);});
 document.getElementById("forgotForm").addEventListener("submit",async e=>{e.preventDefault();const f=e.currentTarget,email=emailValue(f);setAuthBusy(f,true);try{await otpRequest("send_reset_otp",{email});pendingRecoveryEmail=email;authPanel("resetPanel");clearOtpBoxes("resetToken");authFeedback("If an account exists for this Gmail, a reset code has been sent.");startResetOtpTimer(300,60);}catch(err){authFeedback(errorText(err),true);}finally{setAuthBusy(f,false);}});document.getElementById("resendReset").addEventListener("click",async()=>{const button=document.getElementById("resendReset");button.disabled=true;try{await otpRequest("send_reset_otp",{email:pendingRecoveryEmail});clearOtpBoxes("resetToken");startResetOtpTimer(300,60);authFeedback("A new reset code has been sent.");}catch(err){button.disabled=false;authFeedback(errorText(err),true);}});
 document.getElementById("resetForm").addEventListener("submit",async e=>{e.preventDefault();const f=e.currentTarget,password=f.elements.password.value;if(updatePasswordMeter(resetPasswordInput,"reset","data-reset-password-rule","resetUpdatePasswordButton")!==100){authFeedback("Complete all 5 password-strength checks to reach 100%.",true);return;}if(password!==f.elements.confirmPassword.value){authFeedback("Passwords do not match.",true);return;}setAuthBusy(f,true);try{await otpRequest("verify_reset_otp",{email:pendingRecoveryEmail,otp:f.elements.token.value.trim(),newPassword:password});clearInterval(resetOtpTimer);clearOtpBoxes("resetToken");authPanel("loginPanel");authFeedback("Password updated. Login with your new password.");}catch(err){authFeedback(errorText(err),true);}finally{setAuthBusy(f,false);}});
 document.querySelectorAll("[data-account-tab]").forEach(btn=>btn.addEventListener("click",()=>window.showAccountView(btn.dataset.accountTab)));document.getElementById("accountBackOverview")?.addEventListener("click",()=>{window.showAccountView("dashboard");document.querySelector('.account-sidebar [data-account-tab="dashboard"]')?.focus({preventScroll:true});});
 const accountPanel=document.getElementById("signedInPanel"),accountMenu=document.getElementById("accountMenuToggle"),accountScrim=document.getElementById("accountSidebarScrim"),accountSidebar=document.getElementById("accountSidebar");
 document.querySelectorAll("[data-account-global]").forEach(btn=>btn.addEventListener("click",()=>{const dest=btn.dataset.accountGlobal;if(dest==="account")return;document.querySelectorAll(".account-global-links [data-account-global]").forEach(x=>x.classList.toggle("active",x===btn));window.EbookNavigate(dest==="seller"?"seller":dest==="home"?"home":"books");}));
  const dashboardAvatarButton=document.getElementById("dashboardAvatar");
 const openProfileFromAvatar=()=>window.showAccountView("profile");
 dashboardAvatarButton?.setAttribute("role","button");dashboardAvatarButton?.setAttribute("tabindex","0");dashboardAvatarButton?.setAttribute("aria-label","Change profile photo");dashboardAvatarButton?.setAttribute("title","Change profile photo");dashboardAvatarButton?.addEventListener("click",openProfileFromAvatar);dashboardAvatarButton?.addEventListener("keydown",event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();openProfileFromAvatar();}});
 const accountBack=document.getElementById("accountBackButton");
 const closeAccountScreen=()=>{accountPanel.classList.remove("account-screen-open","account-menu-open");accountPanel.hidden=true;accountPanel.setAttribute("aria-hidden","true");document.body.classList.remove("account-screen-active");document.body.dataset.appView="home";history.replaceState({ebookView:"home"},"",new URL("./",document.baseURI).pathname);};
 document.querySelectorAll(".mobile-bottom-nav a").forEach(link=>link.addEventListener("click",event=>{if(!accountPanel.classList.contains("account-screen-open"))return;event.preventDefault();const target=link.getAttribute("href")?.slice(1);closeAccountScreen();setMobileNavActive(target==="books"?"books":"home");document.getElementById(target==="books"?"books":"home")?.scrollIntoView({behavior:"smooth",block:"start"});}));
 accountBack?.addEventListener("click",()=>{if(activeAccountSection!=="dashboard"){window.showAccountView("dashboard");document.querySelector('.account-sidebar [data-account-tab="dashboard"]')?.focus({preventScroll:true});}else closeAccountScreen();});

 const accountDrawerIsMobile=()=>window.matchMedia("(max-width:760px)").matches;
 const closeAccountMenu=()=>{accountPanel.classList.remove("account-menu-open");accountMenu?.setAttribute("aria-expanded","false");accountMenu?.setAttribute("aria-label","Open dashboard sidebar");accountScrim?.setAttribute("aria-hidden","true");if(accountSidebar)accountSidebar.inert=accountDrawerIsMobile();};
 accountMenu?.addEventListener("click",()=>{const open=!accountPanel.classList.contains("account-menu-open");accountPanel.classList.toggle("account-menu-open",open);accountMenu.setAttribute("aria-expanded",String(open));accountMenu.setAttribute("aria-label",open?"Close dashboard sidebar":"Open dashboard sidebar");accountScrim?.setAttribute("aria-hidden",String(!open));if(accountSidebar)accountSidebar.inert=!open&&accountDrawerIsMobile();if(open)accountSidebar?.querySelector(".account-tab.active")?.focus({preventScroll:true});});document.addEventListener("keydown",event=>{if(event.key==="Escape"&&accountPanel.classList.contains("account-menu-open")){closeAccountMenu();accountMenu?.focus({preventScroll:true});}});
 document.getElementById("accountSidebarClose")?.addEventListener("click",()=>{closeAccountMenu();accountMenu?.focus({preventScroll:true});});
 accountScrim?.addEventListener("click",()=>{closeAccountMenu();accountMenu?.focus({preventScroll:true});});
 document.querySelectorAll(".account-sidebar [data-account-tab]").forEach(btn=>btn.addEventListener("click",closeAccountMenu));

 document.getElementById("accountSidebarLogout").addEventListener("click",performLogout);
 document.getElementById("sellerBackButton")?.addEventListener("click",()=>{sellerPanel.classList.remove("seller-menu-open","seller-screen-open");document.getElementById("sellerMenuToggle")?.setAttribute("aria-expanded","false");sellerPanel.hidden=true;sellerPanel.setAttribute("aria-hidden","true");document.body.classList.remove("seller-screen-active");document.body.classList.add("account-screen-active");document.body.dataset.appView="account";signed.hidden=false;signed.classList.add("account-screen-open");signed.setAttribute("aria-hidden","false");window.showAccountView("dashboard");history.replaceState({ebookView:"account"},"",new URL("account/",document.baseURI).pathname);window.dispatchEvent(new Event("ebook:account-open"));});
 document.getElementById("sellerLogoutButton").addEventListener("click",performLogout);
 document.getElementById("browseBooksLink")?.addEventListener("click",()=>closeAuth());
 document.getElementById("profileForm").addEventListener("submit",async e=>{e.preventDefault();const f=e.currentTarget,fullName=f.elements.fullName.value.trim();if(!fullName){authFeedback("Please enter your full name.",true);return;}const button=document.getElementById("saveProfileButton"),toggle=document.getElementById("showGoogleAvatar"),showGoogle=!!toggle?.checked,avatarId=showGoogle?null:(Number(pendingAvatarId)||1);button.disabled=true;button.textContent="Saving…";try{const {data,error}=await authClient.auth.updateUser({data:{full_name:fullName,show_google_avatar:showGoogle,avatar_id:avatarId}});if(error)throw error;pendingAvatarId=avatarId;showUser(data.user);await syncKnowledgePublicProfile(data.user,showGoogle);const feedback=document.getElementById("presetAvatarFeedback");if(feedback)feedback.textContent=showGoogle?"Google profile photo preference saved.":"Your selected avatar has been saved.";accountFeedback("profileFeedback","Profile updated successfully.");}catch(err){accountFeedback("profileFeedback",errorText(err),true);}finally{button.disabled=false;button.innerHTML="Save Profile <span>→</span>";}});
 const avatarGrid=document.getElementById("presetAvatarGrid");if(avatarGrid){avatarGrid.innerHTML=PRESET_AVATARS.map(p=>'<button type="button" class="preset-avatar-option" data-preset-avatar="'+p.id+'" data-avatar-fallback="'+p.label.split(/\\s+/).map(x=>x[0]).join("").slice(0,2).toUpperCase()+'" aria-pressed="false"><img class="preset-human-avatar" src="'+presetAvatarUrl(p.id)+'" alt="'+p.label+'" loading="lazy" decoding="async" onerror="this.onerror=null;this.remove();this.parentElement.classList.add(\'avatar-image-failed\')"><small>'+p.label+'</small></button>').join("");avatarGrid.addEventListener("click",event=>{const button=event.target.closest("[data-preset-avatar]");if(!button)return;const id=Number(button.dataset.presetAvatar);if(!Number.isInteger(id)||id<1||id>12)return;pendingAvatarId=id;const toggle=document.getElementById("showGoogleAvatar");if(toggle)toggle.checked=false;avatarGrid.querySelectorAll("[data-preset-avatar]").forEach(x=>{const active=x===button;x.classList.toggle("selected",active);x.setAttribute("aria-pressed",String(active));});const feedback=document.getElementById("presetAvatarFeedback");if(feedback)feedback.textContent="Avatar selected. Tap Save Profile to apply it.";const details=googleProfileDetails(window.currentEbookUser||null);const preview=document.getElementById("accountAvatar");if(preview)setAvatarElement(preview,document.getElementById("accountName")?.textContent||"Reader","",false,id);const dash=document.getElementById("dashboardAvatar");if(dash)setAvatarElement(dash,document.getElementById("dashboardName")?.textContent||"Reader","",false,id);});}
 document.getElementById("showGoogleAvatar")?.addEventListener("change",e=>{const enabled=e.currentTarget.checked;if(enabled){const feedback=document.getElementById("presetAvatarFeedback");if(feedback)feedback.textContent="Google profile photo will be used after you tap Save Profile.";}else if(!pendingAvatarId){pendingAvatarId=Number(window.currentEbookUser?.user_metadata?.avatar_id)||1;const first=avatarGrid?.querySelector('[data-preset-avatar="'+pendingAvatarId+'"]');first?.click();}});
 document.getElementById("changePasswordForm").addEventListener("submit",async e=>{e.preventDefault();const f=e.currentTarget,currentPassword=f.elements.currentPassword.value,newPassword=f.elements.newPassword.value,confirmPassword=f.elements.confirmPassword.value;if(newPassword.length<8){authFeedback("New password must be at least 8 characters.",true);return;}if(newPassword!==confirmPassword){authFeedback("New password and confirmation do not match.",true);return;}if(currentPassword===newPassword){authFeedback("Choose a different new password.",true);return;}const button=f.querySelector('button[type="submit"]');button.disabled=true;button.textContent="Updating…";try{const {error}=await authClient.auth.updateUser({current_password:currentPassword,password:newPassword});if(error)throw error;f.reset();accountFeedback("securityFeedback","Password changed successfully.");}catch(err){accountFeedback("securityFeedback",errorText(err),true);}finally{button.disabled=false;button.innerHTML="Save New Password <span>→</span>";}});
 document.getElementById("sidebarSignOut").addEventListener("click",performLogout);
 
}
window.EbookAuth={
 open:async()=>{if(!authClient){openAuth();authPanel("loginPanel");authFeedback("Login service is unavailable. Refresh and try again.",true);return;}try{const {data,error}=await authClient.auth.getSession();if(error)throw error;const user=data.session?.user;if(!user){openAuth();document.getElementById("authGuest").hidden=false;authPanel("loginPanel");return;}renderAuthUser(user);const account=document.getElementById("signedInPanel"),seller=document.getElementById("sellerPanel");seller.hidden=true;seller.classList.remove("seller-screen-open","seller-menu-open");document.body.classList.remove("seller-screen-active");closeAuth();document.getElementById("authModal")?.classList.remove("open");
  // Detach the full-screen account workspace from the auth modal. The modal can
  // have its own clipping/stacking context, which was cutting off the welcome card.
  if(account.parentElement!==document.body)document.body.appendChild(account);
  account.hidden=false;account.classList.add("account-screen-open");document.getElementById("accountSidebar")?.removeAttribute("inert");account.setAttribute("aria-hidden","false");window.showAccountView("dashboard");account.scrollTop=0;window.scrollTo({top:0,left:0,behavior:"instant"});document.body.classList.remove("community-screen-active","seller-screen-active");document.body.classList.add("account-screen-active");document.body.dataset.appView="account";const accountUrl=new URL("./",document.baseURI);accountUrl.searchParams.set("view","account");const accountPath=accountUrl.pathname+accountUrl.search;if(accountRouteRequested())history.replaceState({ebookView:"account"},"",accountPath);else history.pushState({ebookView:"account"},"",accountPath);setMobileNavActive("account");window.dispatchEvent(new Event("ebook:account-open"));}catch(error){console.error("Could not open your Account:",error);closeAuth();showStatusCard("Account temporarily unavailable",errorText(error)+" Please retry in a moment.","error",3200);}},
 openSeller:async()=>{
  const seller=document.getElementById("sellerPanel"),account=document.getElementById("signedInPanel"),menu=document.getElementById("sellerMenuToggle");
  if(!seller||!account){console.error("Seller panel markup is missing.");openAuth();authPanel("loginPanel");authFeedback("Seller Dashboard markup is missing. Please reload the page.",true);return;}
  if(!authClient){pendingSellerAfterLogin=true;openAuth();document.getElementById("authGuest").hidden=false;authPanel("loginPanel");authFeedback("Please sign in to open your Seller Dashboard.",true);return;}
  let user=null;
  try{
   const sessionResult=await Promise.race([authClient.auth.getSession(),new Promise((_,reject)=>setTimeout(()=>reject(new Error("Login check timed out. Check your connection and try again.")),7000))]);
   if(sessionResult.error)throw sessionResult.error;
   user=sessionResult.data?.session?.user||null;
  }catch(error){
   console.error("Seller session check failed:",error);
   seller.hidden=true;seller.classList.remove("seller-screen-open","seller-menu-open");seller.setAttribute("aria-hidden","true");
   document.body.classList.remove("seller-screen-active");
   openAuth();document.getElementById("authGuest").hidden=false;authPanel("loginPanel");authFeedback("We could not verify your login. Please retry: "+errorText(error),true);return;
  }
  if(!user){
   seller.hidden=true;seller.classList.remove("seller-screen-open","seller-menu-open");seller.setAttribute("aria-hidden","true");
   document.body.classList.remove("seller-screen-active");
   pendingSellerAfterLogin=true;openAuth();document.getElementById("authGuest").hidden=false;authPanel("loginPanel");
   authFeedback("Please sign in. Your Seller Dashboard will open automatically after login.");return;
  }
  renderAuthUser(user);
  seller.removeAttribute("style");
  if(seller.parentElement!==document.body)document.body.appendChild(seller);
  seller.hidden=false;seller.removeAttribute("hidden");seller.setAttribute("aria-hidden","false");
  seller.classList.add("seller-screen-open");seller.classList.remove("seller-menu-open");
  seller.scrollTop=0;window.scrollTo({top:0,behavior:"instant"});
  account.hidden=true;account.classList.remove("account-screen-open","account-menu-open");account.setAttribute("aria-hidden","true");
  menu?.setAttribute("aria-expanded","false");
  document.body.classList.remove("account-screen-active","community-screen-active");document.body.classList.add("seller-screen-active");document.body.dataset.appView="seller";if(location.hash!=="#seller")history.pushState({ebookView:"seller"},"","#seller");setMobileNavActive("seller");
  const greeting=document.getElementById("sellerGreeting"),status=document.getElementById("sellerStatus");
  if(greeting)greeting.textContent="Opening your Seller Dashboard…";
  if(status)status.textContent="Loading seller workspace";
  document.querySelector('#sellerPanel [data-seller-jump="sellerOverview"]')?.click();
  closeAuth();window.dispatchEvent(new Event("ebook:seller-open"));
  if(greeting)greeting.textContent="Seller Dashboard is ready.";
  if(status)status.textContent="Workspace";
 },
 requireLogin:()=>{if(window.currentEbookUser)return true;showLoginRequiredCard();return false;},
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
