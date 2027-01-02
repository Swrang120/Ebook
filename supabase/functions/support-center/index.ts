import { createClient } from "npm:@supabase/supabase-js@2";
const allowedOrigins = new Set(["https://swrang120.github.io","https://ebooklearn.us.cc","https://www.ebooklearn.us.cc"]);
const cors = (origin:string|null) => ({
 "Access-Control-Allow-Origin": origin && allowedOrigins.has(origin) ? origin : "https://ebooklearn.us.cc",
 "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type",
 "Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"
});
const json=(body:unknown,status=200,origin:string|null=null)=>new Response(JSON.stringify(body),{status,headers:{...cors(origin),"Content-Type":"application/json"}});
const supabaseUrl=Deno.env.get("SUPABASE_URL")||"";
const serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||Deno.env.get("SERVICE_ROLE_KEY")||"";
const admin=createClient(supabaseUrl,serviceKey,{auth:{autoRefreshToken:false,persistSession:false}});
const clean=(v:unknown,n:number)=>String(v??"").trim().slice(0,n);
const decodeB64Url=(value:string)=>{const s=value.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(value.length/4)*4,"=");return new TextDecoder().decode(Uint8Array.from(atob(s),c=>c.charCodeAt(0)));};
function gmailText(part:any):string{if(part?.mimeType==="text/plain"&&part?.body?.data)return decodeB64Url(part.body.data);for(const child of part?.parts||[]){const value=gmailText(child);if(value)return value;}return "";}
async function getGmailToken(){const clientId=Deno.env.get("GMAIL_CLIENT_ID")||"",clientSecret=Deno.env.get("GMAIL_CLIENT_SECRET")||"",refreshToken=Deno.env.get("GMAIL_REFRESH_TOKEN")||"";if(!clientId||!clientSecret||!refreshToken)throw new Error("Gmail sync is not configured. Add GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET and GMAIL_REFRESH_TOKEN as Supabase secrets.");const response=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({client_id:clientId,client_secret:clientSecret,refresh_token:refreshToken,grant_type:"refresh_token"})});const data=await response.json();if(!response.ok||!data.access_token)throw new Error("Gmail OAuth refresh failed. Reconnect the support mailbox.");return data.access_token as string;}

Deno.serve(async req=>{
 const origin=req.headers.get("Origin");
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors(origin)});
 if(req.method!=="POST")return json({error:"Method not allowed."},405,origin);
 if(origin&&!allowedOrigins.has(origin))return json({error:"Origin not allowed."},403,origin);
 try{
  const token=(req.headers.get("Authorization")||"").match(/^Bearer\s+(.+)$/i)?.[1];
  if(!token)return json({error:"Please sign in to open your support inbox."},401,origin);
  const {data:auth,error:authError}=await admin.auth.getUser(token);
  if(authError||!auth.user?.id||!auth.user.email)return json({error:"Your session expired. Please sign in again."},401,origin);
  const user=auth.user,email=user.email.toLowerCase(),isAdmin=user.id==="5ffc77c7-7278-4ec9-9480-a9838fe3e389"&&email==="sboro3235@gmail.com"&&user.app_metadata?.role==="admin"&&(user.app_metadata?.owner===true||user.app_metadata?.owner==="true");
  const body=await req.json(),action=clean(body.action,40);
  const owned=(q:any)=>q.is("deleted_at",null).or(`user_id.eq.${user.id},customer_email.eq.${email}`);
  if(action==="list"||action==="admin-list"){
   const isListAdmin=action==="admin-list";
   if(isListAdmin&&!isAdmin)return json({error:"Admin access required."},403,origin);
   let query=admin.from("ebook_support_tickets").select("id,ticket_number,user_id,customer_name,customer_email,customer_whatsapp,category,subject,message,status,support_state,created_at,replied_at,last_seen_at,user_blocked,cooldown_seconds,cooldown_until").is("deleted_at",null).order("created_at",{ascending:false}).limit(isListAdmin?250:100);
   if(!isListAdmin)query=owned(query);
   const {data:rows,error}=await query;if(error)throw error;
   const ids=(rows||[]).map((t:any)=>t.id);let counts:Record<string,number>={};
   if(ids.length){const {data:msgs,error:me}=await admin.from("ebook_support_messages").select("ticket_id").in("ticket_id",ids);if(me)throw me;for(const m of msgs||[])counts[m.ticket_id]=(counts[m.ticket_id]||0)+1;}
   return json({ok:true,tickets:(rows||[]).map((t:any)=>({...t,message_count:(counts[t.id]||0)+1}))},200,origin);
  }
  const ticketId=clean(body.ticketId,64);
  if(!ticketId)return json({error:"Ticket not found."},400,origin);
  const q=admin.from("ebook_support_tickets").select("id,ticket_number,user_id,customer_email,customer_name,customer_whatsapp,category,subject,message,status,support_state,created_at,deleted_at,user_blocked,cooldown_seconds,cooldown_until").eq("id",ticketId);
  const {data:ticket,error:te}=await (isAdmin?q:owned(q)).maybeSingle();if(te)throw te;if(!ticket)return json({error:"Ticket not found."},404,origin);
  if(action==="detail"){
   const {data:messages,error}=await admin.from("ebook_support_messages").select("id,sender_type,sender_name,body,created_at").eq("ticket_id",ticket.id).order("created_at",{ascending:true});if(error)throw error;
   return json({ok:true,ticket,messages:[{id:"original-"+ticket.id,sender_type:"customer",sender_name:ticket.customer_name,body:ticket.message,created_at:ticket.created_at},...(messages||[])]},200,origin);
  }
  if(action==="reply"){
   if(ticket.support_state==="closed")return json({error:"This ticket is closed. Ask support to reopen it before replying."},409,origin);
   if(ticket.user_blocked)return json({error:"Messaging is disabled for this account. Contact support through the registered email."},403,origin);
   if(ticket.cooldown_until&&new Date(ticket.cooldown_until).getTime()>Date.now())return json({error:"Please wait until the message cooldown ends.",cooldownUntil:ticket.cooldown_until},429,origin);
   const message=clean(body.message,5000);if(message.length<2)return json({error:"Write a message before sending."},400,origin);
   const {error}=await admin.from("ebook_support_messages").insert({ticket_id:ticket.id,sender_type:"customer",sender_user_id:user.id,sender_name:clean(user.user_metadata?.full_name||user.user_metadata?.name||ticket.customer_name,80),body:message});if(error)throw error;
   const until=Number(ticket.cooldown_seconds)>0?new Date(Date.now()+Number(ticket.cooldown_seconds)*1000).toISOString():null;
   const {error:ue}=await admin.from("ebook_support_tickets").update({support_state:"pending",replied_at:null,cooldown_until:until}).eq("id",ticket.id);if(ue)throw ue;
   return json({ok:true,cooldownUntil:until},200,origin);
  }
  if(action==="delete"){
   if(isAdmin)return json({error:"Use admin controls to manage tickets."},403,origin);
   const {error}=await admin.from("ebook_support_tickets").update({deleted_at:new Date().toISOString()}).eq("id",ticket.id);if(error)throw error;return json({ok:true},200,origin);
  }
  if(["admin-seen","admin-reply","admin-close","admin-reopen","admin-set-cooldown","admin-block","admin-unblock"].includes(action)){
   if(!isAdmin)return json({error:"Admin access required."},403,origin);
   if(action==="admin-seen"){const {error}=await admin.from("ebook_support_tickets").update({support_state:"seen",last_seen_at:new Date().toISOString()}).eq("id",ticket.id);if(error)throw error;return json({ok:true},200,origin);}
   if(action==="admin-close"||action==="admin-reopen"){const state=action==="admin-close"?"closed":"pending";const {error}=await admin.from("ebook_support_tickets").update({support_state:state,status:action==="admin-close"?"closed":"open"}).eq("id",ticket.id);if(error)throw error;return json({ok:true},200,origin);}
   if(action==="admin-set-cooldown"){
    const seconds=Math.max(0,Math.min(86400,Math.floor(Number(body.seconds)||0)));
    const until=seconds?new Date(Date.now()+seconds*1000).toISOString():null;
    const {error}=await admin.from("ebook_support_tickets").update({cooldown_seconds:seconds,cooldown_until:until}).eq("id",ticket.id);if(error)throw error;return json({ok:true,cooldownSeconds:seconds,cooldownUntil:until},200,origin);
   }
   if(action==="admin-block"||action==="admin-unblock"){
    const blocked=action==="admin-block";
    let update=admin.from("ebook_support_tickets").update({user_blocked:blocked});
    if(ticket.user_id)update=update.eq("user_id",ticket.user_id);else update=update.eq("customer_email",ticket.customer_email);
    const {error}=await update;if(error)throw error;return json({ok:true,userBlocked:blocked},200,origin);
   }
   if(ticket.support_state==="closed")return json({error:"Re-open this ticket before sending a reply."},409,origin);
   const message=clean(body.message,5000);if(message.length<2)return json({error:"Write a reply first."},400,origin);
   const {error:ie}=await admin.from("ebook_support_messages").insert({ticket_id:ticket.id,sender_type:"support",sender_name:"EBOOK LEARN Support",body:message});if(ie)throw ie;
   const seconds=Number(ticket.cooldown_seconds)||0,until=seconds?new Date(Date.now()+seconds*1000).toISOString():null;
   const {error:ue}=await admin.from("ebook_support_tickets").update({support_state:"replied",replied_at:new Date().toISOString(),cooldown_until:until}).eq("id",ticket.id);if(ue)throw ue;
   let emailSent=false;const privateKey=Deno.env.get("EMAILJS_PRIVATE_KEY")||"";
   if(privateKey){try{const mail=await fetch("https://api.emailjs.com/api/v1.0/email/send",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({service_id:"service_e8av7vd",template_id:"template_gp17de9",user_id:"UeG_CCzG6W_JS-yQA",accessToken:privateKey,template_params:{to_email:ticket.customer_email,to_name:ticket.customer_name,ticket_id:ticket.ticket_number,ticket_number:ticket.ticket_number,user_name:ticket.customer_name,user_email:ticket.customer_email,user_whatsapp:ticket.customer_whatsapp||"",category:ticket.category,subject:"Re: "+ticket.subject,message,created_at:new Date().toISOString(),app_name:"EBOOK LEARN",has_attachment:"no"}})});emailSent=mail.ok;if(!mail.ok)console.error("Support reply email failed:",mail.status,(await mail.text()).slice(0,300));}catch(mailError){console.error("Support reply email error:",mailError);}}
   return json({ok:true,emailSent,cooldownUntil:until},200,origin);
  }
  if(action==="gmail-sync"){
   if(!isAdmin)return json({error:"Admin access required."},403,origin);
   const access=await getGmailToken();
   const listResponse=await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=100&q=in%3Asent%20newer_than%3A90d",{headers:{Authorization:"Bearer "+access}});
   const listing=await listResponse.json();if(!listResponse.ok)throw new Error(listing.error?.message||"Could not read Gmail sent messages.");
   let imported=0,skipped=0;
   for(const item of listing.messages||[]){
    const response=await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/"+encodeURIComponent(item.id)+"?format=full",{headers:{Authorization:"Bearer "+access}});
    const msg=await response.json();if(!response.ok){skipped++;continue;}
    const hs=msg.payload?.headers||[],subject=String(hs.find((h:any)=>String(h.name).toLowerCase()==="subject")?.value||""),from=String(hs.find((h:any)=>String(h.name).toLowerCase()==="from")?.value||"").toLowerCase();
    if(!from.includes("ebooklearnofficial@gmail.com")){skipped++;continue;}
    const ref=(subject+" "+String(msg.snippet||"")).match(/#EBL-\d{4}-\d{4,5}/i);if(!ref){skipped++;continue;}
    const {data:ticket,error:ticketError}=await admin.from("ebook_support_tickets").select("id").eq("ticket_number",ref[0]).is("deleted_at",null).maybeSingle();
    if(ticketError||!ticket){skipped++;continue;}
    const {data:duplicate,error:dupError}=await admin.from("ebook_support_messages").select("id").eq("email_message_id",item.id).maybeSingle();
    if(dupError)throw dupError;if(duplicate){skipped++;continue;}
    const message=gmailText(msg.payload).trim().slice(0,5000);if(message.length<2){skipped++;continue;}
    const {error:insertError}=await admin.from("ebook_support_messages").insert({ticket_id:ticket.id,sender_type:"support",sender_name:"EBOOK LEARN Support",body:message,email_message_id:item.id});
    if(insertError)throw insertError;
    const {error:updateError}=await admin.from("ebook_support_tickets").update({support_state:"replied",replied_at:new Date(Number(msg.internalDate)||Date.now()).toISOString()}).eq("id",ticket.id);
    if(updateError)throw updateError;imported++;
   }
   return json({ok:true,imported,skipped},200,origin);
  }
  return json({error:"Unknown support action."},400,origin);
 }catch(error){console.error("support-center:",error);return json({error:error instanceof Error?error.message:"Support request failed."},500,origin);}
});