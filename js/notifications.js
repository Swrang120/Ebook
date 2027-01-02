(()=>{"use strict";
 const client=window.EbookAuth?.getClient?.();
 if(!client)return;
 const $=id=>document.getElementById(id);
 const escapeHTML=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 let userId=null,channel=null,rows=[],loading=false;
 const typeIcon={success:"✓",warning:"⚠",error:"!",gold:"✦",info:"i"};
 function updateBadge(){
  const count=rows.filter(row=>!row.is_read).length;
  const badge=$("notificationUnreadBadge"),dot=$("accountNotificationDot"),sidebarBadge=$("sidebarNotificationBadge"),menu=$("menuTrigger");
  if(badge){badge.textContent=count>99?"99+":String(count);badge.hidden=count===0;}
  if(dot)dot.hidden=count===0;
  if(sidebarBadge){sidebarBadge.textContent=count>99?"99+":String(count);sidebarBadge.hidden=count===0;}
  if(menu){menu.classList.toggle("has-unread",count>0);menu.setAttribute("aria-label",count?"Open navigation menu, "+count+" unread notifications":"Open navigation menu");}
 }
 function render(){
  const host=$("notificationList");if(!host)return;
  updateBadge();
  if(!rows.length){host.innerHTML='<div class="notification-empty"><span>✦</span><b>You are all caught up</b><p>New account updates will appear here.</p></div>';return;}
  host.innerHTML=rows.map(row=>'<article class="notification-item notification-'+escapeHTML(row.type||"info")+(row.is_read?" is-read":" is-unread")+'" data-notification-id="'+escapeHTML(row.id)+'"><span class="notification-type-icon" aria-hidden="true">'+(typeIcon[row.type]||"i")+'</span><div class="notification-copy"><div class="notification-item-head"><strong>'+escapeHTML(row.title)+'</strong>'+(row.is_read?'':'<span class="notification-new-pill">NEW</span>')+'</div><p>'+escapeHTML(row.message)+'</p><time datetime="'+escapeHTML(row.created_at)+'">'+escapeHTML(new Date(row.created_at).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"}))+'</time></div>'+(row.is_read?'':'<button type="button" class="notification-mark-one" aria-label="Mark as read">✓</button>')+'</article>').join("");
 }
 async function load(){
  if(!userId||loading)return;loading=true;
  const host=$("notificationList");if(host&&!rows.length)host.innerHTML='<div class="notification-empty">Loading your notifications…</div>';
  try{
   const {data,error}=await client.from("user_notifications").select("id,title,message,type,is_read,created_at").eq("user_id",userId).order("created_at",{ascending:false}).limit(100);
   if(error)throw error;rows=data||[];render();
  }catch(error){console.error("Notifications could not load:",error);if(host)host.innerHTML='<div class="notification-empty notification-load-error">Notifications are temporarily unavailable. Please refresh and try again.</div>';}
  finally{loading=false;}
 }
 async function connect(){
  const {data,error}=await client.auth.getUser();if(error||!data?.user){userId=null;rows=[];updateBadge();return;}
  if(userId===data.user.id)return;
  if(channel)await client.removeChannel(channel);
  userId=data.user.id;rows=[];
  channel=client.channel("user-notifications-"+userId).on("postgres_changes",{event:"*",schema:"public",table:"user_notifications",filter:"user_id=eq."+userId},()=>load()).subscribe();
  await load();
 }
 document.addEventListener("click",async event=>{
  const item=event.target.closest("[data-notification-id]");if(!item||!event.target.closest(".notification-mark-one"))return;
  const id=item.dataset.notificationId;if(!userId||!id)return;
  const {error}=await client.from("user_notifications").update({is_read:true}).eq("id",id).eq("user_id",userId);
  if(error){console.error("Could not mark notification as read:",error);return;}
  const row=rows.find(value=>value.id===id);if(row)row.is_read=true;render();
 });
 $("notificationsMarkAll")?.addEventListener("click",async event=>{
  const button=event.currentTarget;if(!userId)return;
  button.disabled=true;
  try{const {error}=await client.from("user_notifications").update({is_read:true}).eq("user_id",userId).eq("is_read",false);if(error)throw error;rows.forEach(row=>row.is_read=true);render();}
  catch(error){console.error("Could not mark notifications as read:",error);button.textContent="Please retry";}
  finally{button.disabled=false;}
 });
 window.addEventListener("ebook:account-open",connect);
 window.addEventListener("ebook:auth-session-ready",connect);
 window.addEventListener("ebook:notifications-open",load);
 window.addEventListener("focus",()=>{if(userId)load();});
 document.addEventListener("visibilitychange",()=>{if(!document.hidden&&userId)load();});
 if(window.currentEbookUser)connect();
})();