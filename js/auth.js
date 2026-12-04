/* Supabase browser auth. The publishable key is designed for public clients; never add a service-role key here. */
const SUPABASE_URL="https://qlavjubddlihifeenhyw.supabase.co";
const SUPABASE_PUBLISHABLE_KEY="sb_publishable_cIyLlR7QDFk7pc6DeRWkjg_m6BlCK-Q";
const authClient=window.supabase?.createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
let pendingSignupEmail="",pendingRecoveryEmail="";
const authPanels=["loginPanel","signupPanel","verifyPanel","forgotPanel","resetPanel"];
function authFeedback(message,isError=false){const el=document.getElementById("authFeedback");el.textContent=message;el.classList.toggle("error",isError);}
function authPanel(name){authPanels.forEach(id=>document.getElementById(id).hidden=id!==name);authFeedback("");}
function openAuth(){document.getElementById("authModal").classList.add("open");document.getElementById("authModal").setAttribute("aria-hidden","false");}
function closeAuth(){document.getElementById("authModal").classList.remove("open");document.getElementById("authModal").setAttribute("aria-hidden","true");}
function setAuthBusy(form,busy){const button=form.querySelector('button[type="submit"]');if(button){button.disabled=busy;button.dataset.originalText??=button.textContent;button.textContent=busy?"Please wait…":button.dataset.originalText;}}
function authError(error){return error?.message||"Something went wrong. Please try again.";}
function emailValue(form){return form.elements.email.value.trim().toLowerCase();}
function initAuth(){
 if(!authClient){authFeedback("Authentication library could not load. Refresh and try again.",true);return;}
 const guest=document.getElementById("authGuest"),signed=document.getElementById("signedInPanel");
 const showUser=user=>{guest.hidden=!!user;signed.hidden=!user;if(user){document.getElementById("accountName").textContent=user.user_metadata?.full_name||"Reader";document.getElementById("accountEmail").textContent=user.email||"";document.getElementById("accountButton").textContent="My Account ✓";}else{document.getElementById("accountButton").innerHTML='My Account <span>↗</span>';}};
 authClient.auth.getSession().then(({data})=>showUser(data.session?.user||null));
 authClient.auth.onAuthStateChange((_event,session)=>showUser(session?.user||null));
 document.getElementById("authClose").addEventListener("click",closeAuth);
 document.getElementById("authModal").addEventListener("click",e=>{if(e.target.id==="authModal")closeAuth();});
 document.querySelectorAll("[data-auth-tab]").forEach(btn=>btn.addEventListener("click",()=>{document.querySelectorAll("[data-auth-tab]").forEach(x=>x.classList.toggle("active",x===btn));authPanel(btn.dataset.authTab==="login"?"loginPanel":"signupPanel");}));
 document.getElementById("forgotOpen").addEventListener("click",()=>authPanel("forgotPanel"));
 document.getElementById("backToLogin").addEventListener("click",()=>authPanel("loginPanel"));
 document.getElementById("signupForm").addEventListener("submit",async e=>{e.preventDefault();const f=e.currentTarget;const fullName=f.elements.fullName.value.trim(),mobile=f.elements.mobile.value.trim(),email=emailValue(f),password=f.elements.password.value,confirm=f.elements.confirmPassword.value;if(password!==confirm){authFeedback("Passwords do not match.",true);return;}if(password.length<8){authFeedback("Use at least 8 characters for your password.",true);return;}if(!/^[+()\d\s-]{7,16}$/.test(mobile)){authFeedback("Enter a valid mobile number.",true);return;}setAuthBusy(f,true);const {error}=await authClient.auth.signUp({email,password,options:{data:{full_name:fullName,mobile},emailRedirectTo:location.origin+location.pathname}});setAuthBusy(f,false);if(error){authFeedback(authError(error),true);return;}pendingSignupEmail=email;document.getElementById("verifyMessage").textContent="Enter the 6-digit code sent to "+email+". If no code arrives, check spam or resend after the cooldown.";authPanel("verifyPanel");});
 document.getElementById("verifyForm").addEventListener("submit",async e=>{e.preventDefault();const f=e.currentTarget;setAuthBusy(f,true);const {error}=await authClient.auth.verifyOtp({email:pendingSignupEmail,token:f.elements.token.value.trim(),type:"email"});setAuthBusy(f,false);if(error){authFeedback(authError(error),true);return;}authFeedback("Account created successfully. You are now logged in.");setTimeout(closeAuth,1000);});
 document.getElementById("resendSignup").addEventListener("click",async()=>{if(!pendingSignupEmail){authFeedback("Start account creation again.",true);return;}const {error}=await authClient.auth.resend({type:"signup",email:pendingSignupEmail});authFeedback(error?authError(error):"A new verification code has been requested.",!!error);});
 document.getElementById("loginForm").addEventListener("submit",async e=>{e.preventDefault();const f=e.currentTarget;setAuthBusy(f,true);const {error}=await authClient.auth.signInWithPassword({email:emailValue(f),password:f.elements.password.value});setAuthBusy(f,false);if(error){authFeedback(authError(error),true);return;}authFeedback("Login successful.");setTimeout(closeAuth,650);});
 document.getElementById("forgotForm").addEventListener("submit",async e=>{e.preventDefault();const f=e.currentTarget;const email=emailValue(f);setAuthBusy(f,true);const {error}=await authClient.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});setAuthBusy(f,false);if(error){authFeedback(authError(error),true);return;}pendingRecoveryEmail=email;authPanel("resetPanel");authFeedback("A password reset code has been requested for "+email+".");});
 document.getElementById("resetForm").addEventListener("submit",async e=>{e.preventDefault();const f=e.currentTarget;const password=f.elements.password.value;if(password!==f.elements.confirmPassword.value){authFeedback("Passwords do not match.",true);return;}setAuthBusy(f,true);const {error:verifyError}=await authClient.auth.verifyOtp({email:pendingRecoveryEmail,token:f.elements.token.value.trim(),type:"recovery"});if(verifyError){setAuthBusy(f,false);authFeedback(authError(verifyError),true);return;}const {error}=await authClient.auth.updateUser({password});setAuthBusy(f,false);if(error){authFeedback(authError(error),true);return;}authFeedback("Password updated. You can now login with your new password.");authPanel("loginPanel");});
 document.getElementById("logoutButton").addEventListener("click",async()=>{const {error}=await authClient.auth.signOut();if(error){authFeedback(authError(error),true);return;}showUser(null);authPanel("loginPanel");authFeedback("You have been logged out.");});
}
window.EbookAuth={open:openAuth,close:closeAuth,getClient:()=>authClient};
document.addEventListener("DOMContentLoaded",initAuth);
