/* EBOOK LEARN owner-only content moderation. Authorization is enforced again by Supabase RLS/RPC. */
(()=>{
 "use strict";
 const $=id=>document.getElementById(id);
 const escapeHtml=value=>String(value??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
 const ownerUser=async()=>{
  const client=window.EbookAuth?.getClient?.();if(!client)throw new Error("Login service unavailable.");
  let {data,error}=await client.auth.refreshSession();
  if(error||!data?.session){const fallback=await client.auth.getSession();if(fallback.error)throw fallback.error;data=fallback.data;}
  const user=data.session?.user;
  if(!user||user.id!=="5ffc77c7-7278-4ec9-9480-a9838fe3e389"||String(user.email||"").toLowerCase()!=="sboro3235@gmail.com"||user.app_metadata?.role!=="admin"||!(user.app_metadata?.owner===true||user.app_metadata?.owner==="true"))throw new Error("Owner permission is missing from the refreshed login token. Sign out and sign in again.");
  return {client,user};
 };
 const showPanel=async()=>{
  const panel=$("adminSection");if(!panel)return false;
  panel.hidden=true;panel.classList.remove("owner-authorized");
  try{await ownerUser();}catch(error){panel.hidden=true;window.EbookDialog?.alert?.("Access denied: "+(error.message||"Owner account required."));return false;}
  ["dashboard","purchases","removed","admin","profile","security"].forEach(key=>{const el=$(key+"Section");if(el)el.hidden=key!=="admin";});
  document.querySelectorAll("[data-account-tab]").forEach(btn=>btn.classList.toggle("active",btn.dataset.accountTab==="admin"));
  panel.classList.add("owner-authorized");panel.hidden=false;return true;
 };
 const inr=n=>"₹"+Number(n||0).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2});
 let paymentQueueChannel=null,paymentQueuePoll=null,paymentQueueRefreshTimer=0;
 function watchPaymentQueue(client){
  if(!paymentQueueChannel){
   paymentQueueChannel=client.channel("owner-ebook-payment-queue")
    .on("postgres_changes",{event:"*",schema:"public",table:"ebook_payments"},()=>{
     if(document.hidden||$("adminSection")?.hidden)return;
     clearTimeout(paymentQueueRefreshTimer);
     paymentQueueRefreshTimer=setTimeout(()=>load(),450);
    }).subscribe();
  }
  if(!paymentQueuePoll)paymentQueuePoll=window.setInterval(()=>{
   if(!document.hidden&&!$("adminSection")?.hidden)load();
  },20000);
 }

 async function renderLyricsDisputeReadOnly(client,payments,host){
  const ids=[...new Set((payments||[]).filter(p=>["verified","completed"].includes(p.status)).map(p=>p.book_id).filter(Boolean))];
  let panel=document.getElementById("ownerLyricsDisputes");
  if(!panel){panel=document.createElement("section");panel.id="ownerLyricsDisputes";panel.className="owner-admin-card";host?.appendChild(panel);}
  if(!ids.length){panel.innerHTML='<div class="owner-admin-card-head"><div><span class="section-kicker">05 · DISPUTE REVIEW</span><h4>Lyrics Order Messages · Read Only</h4></div></div><div class="owner-empty">No verified Lyrics orders to review.</div>';return;}
  const booksResult=await client.from("ebook_seller_books").select("id,title,category").in("id",ids);
  if(booksResult.error)throw booksResult.error;
  const lyricBooks=(booksResult.data||[]).filter(b=>b.category==="Lyrics");
  const lyricIds=new Set(lyricBooks.map(b=>String(b.id)));
  const orders=(payments||[]).filter(p=>lyricIds.has(String(p.book_id))&&["verified","completed"].includes(p.status));
  const orderIds=orders.map(p=>p.id);
  const result=orderIds.length?await client.from("ebook_lyrics_order_messages").select("id,order_id,sender_id,message_type,body,attachment_path,attachment_name,created_at").in("order_id",orderIds).order("created_at",{ascending:true}):{data:[],error:null};
  if(result.error)throw result.error;
  const messages=result.data||[],titles=new Map(lyricBooks.map(b=>[String(b.id),b.title])),attachmentUrls=new Map();
  for(const message of messages){if(!message.attachment_path)continue;const signed=await client.storage.from("ebook-lyrics-order-chat").createSignedUrl(message.attachment_path,300);if(!signed.error&&signed.data?.signedUrl)attachmentUrls.set(message.id,signed.data.signedUrl);}

  panel.innerHTML='<div class="owner-admin-card-head"><div><span class="section-kicker">05 · DISPUTE REVIEW</span><h4>Lyrics Order Messages · Read Only</h4><p>Owner can inspect conversations for disputes. Messages cannot be edited or sent from this panel.</p></div><span class="owner-count">'+orders.length+'</span></div>'+
   (orders.length?orders.map(p=>{
    const rows=messages.filter(m=>String(m.order_id)===String(p.id));
    return '<details class="owner-lyrics-dispute"><summary><b>'+escapeHtml(titles.get(String(p.book_id))||"Lyrics order")+'</b><small>Order '+escapeHtml(String(p.id).slice(0,8).toUpperCase())+' · '+escapeHtml(p.status.toUpperCase())+' · '+rows.length+' messages</small></summary>'+
    (rows.length?rows.map(m=>'<article class="owner-lyrics-message"><b>'+escapeHtml(m.sender_id===p.user_id?"Buyer":"Seller")+' · '+escapeHtml(m.message_type.toUpperCase())+'</b><p>'+escapeHtml(m.body||m.attachment_name||"Attachment")+'</p>'+(attachmentUrls.has(m.id)?'<a class="owner-manuscript-link" href="'+escapeHtml(attachmentUrls.get(m.id))+'" target="_blank" rel="noopener">Open attachment ↗</a>':"")+'<small>'+escapeHtml(new Date(m.created_at).toLocaleString())+'</small></article>').join(""):'<p class="owner-empty">No messages in this order.</p>')+'</details>';
   }).join(""):'<div class="owner-empty">No verified Lyrics orders to review.</div>');
 }
 async function load(){
  let paymentPanelHandled=false;
  const pendingHost=$("ownerAdminPending"),publishedHost=$("ownerAdminPublished"),removedHost=$("ownerAdminRemoved"),paymentsHost=$("ownerAdminPayments");
  [pendingHost,publishedHost,removedHost,paymentsHost].forEach(el=>{if(el)el.textContent="Loading…";});
  try{
   const {client}=await ownerUser();
   watchPaymentQueue(client);
   window.EbookInternationalPayment?.renderAdminQueue($("ownerInternationalDemoQueue"));
   const paymentResult=await client.from("ebook_payments").select("id,user_id,book_id,amount,token_amount,cash_amount,payment_method,payer_name,utr,status,review_note,verification_details,ocr_confidence,ocr_match,upi_app,screenshot_path,created_at,reviewed_at").order("created_at",{ascending:false}).limit(300);
   if(paymentResult.error){paymentPanelHandled=true;if(paymentsHost)paymentsHost.textContent="Buyer payment records could not be loaded: "+paymentResult.error.message;}
   else{
    paymentPanelHandled=true;
    const paymentRows=paymentResult.data||[];
    if($("ownerPaymentBadge"))$("ownerPaymentBadge").textContent=String(paymentRows.length);
    const safeDate=value=>value?new Date(value).toLocaleString():"—";
    paymentsHost.innerHTML=paymentRows.length?(await Promise.all(paymentRows.map(async p=>{
     const state=String(p.status||"pending").toLowerCase();
     const receiptResult=p.screenshot_path?await client.storage.from("ebook-payment-receipts").createSignedUrl(p.screenshot_path,300):null;
     const receiptUrl=receiptResult?.data?.signedUrl||"";
     const bookTitle=(window.EBOOK_BOOKS||[]).find(book=>String(book.id)===String(p.book_id))?.title||("Book ID: "+p.book_id);
     const noteText=String(p.review_note||"");const detectedHint=(noteText.split("System-detected format hint (unverified): ")[1]||"Not available").split(" | ")[0];const selectedMethod=(noteText.split("User-selected payment method: ")[1]||p.upi_app||"Not recorded").split(" | ")[0];const currencyOption=(noteText.split("Currency / Option: ")[1]||"Not recorded").split(" | ")[0];const checks=p.verification_details||{},labels={receiver:"Receiver / UPI ID",amount:"Amount",utr:"UTR",payer:"Payer name",date:"Payment date",success:"Success status"},failed=Object.entries(labels).filter(([key])=>checks[key]!==true).map(([,label])=>label);const actions=state==="pending"?'<div class="owner-book-actions"><button type="button" data-owner-payment="'+escapeHtml(p.id)+'" data-payment-decision="verified">✓ Approve & Unlock</button><button type="button" class="danger" data-owner-payment="'+escapeHtml(p.id)+'" data-payment-decision="rejected">Reject</button></div>':'';return '<article class="owner-payment-row"><div class="owner-payment-main"><b>'+escapeHtml(bookTitle)+'</b><small>Buyer: '+escapeHtml(p.payer_name||"—")+' · Catalogue price: ₹'+Number(p.amount||0).toFixed(2)+'</small><small>Channel: '+escapeHtml(p.payment_method==="international_qr"?"International QR":p.payment_method||"UPI")+' · Platform / App / Bank: '+escapeHtml(p.upi_app||"UPI")+' · Currency / Option: '+escapeHtml(currencyOption)+' · Transaction / Reference ID: '+escapeHtml(p.utr||"—")+'</small><small>System-detected format hint (unverified): '+escapeHtml(detectedHint)+'</small><small>User-selected payment method: '+escapeHtml(selectedMethod)+'</small><small>Submitted: '+escapeHtml(safeDate(p.created_at))+'</small><small>OCR confidence: '+Number(p.ocr_confidence||0).toFixed(1)+'% · OCR match: '+(p.ocr_match?"Yes":"No")+' (evidence only)</small>'+(p.review_note?'<small class="owner-pay-reason">'+escapeHtml(p.review_note)+'</small>':'')+(receiptUrl?'<a class="owner-manuscript-link" href="'+escapeHtml(receiptUrl)+'" target="_blank" rel="noopener">View payment receipt ↗</a>':p.payment_method==="international_qr"?'<small>Reference-only submission · Verify manually in the receiving account</small>':'<small>Receipt image unavailable</small>')+'<div class="owner-pay-track"><span class="done">1 · Submitted</span><span class="'+(p.ocr_match?"done":"problem")+'">2 · OCR evidence</span><span class="'+(state==="pending"?"waiting":state==="verified"?"done":"problem")+'">3 · '+escapeHtml(state==="pending"?"Pending owner review":state==="verified"?"Owner approved":"Rejected")+'</span></div>'+actions+'</div><span class="owner-payment-status status-'+escapeHtml(state)+'">'+escapeHtml(state.toUpperCase())+'</span></article>';
    }))).join(""):'<div class="owner-empty">No buyer payment requests yet.</div>';
   }
   try{await renderLyricsDisputeReadOnly(client,paymentResult.data||[],paymentsHost);}catch(chatReviewError){console.warn("Lyrics dispute messages could not load:",chatReviewError);let disputePanel=document.getElementById("ownerLyricsDisputes");if(!disputePanel){disputePanel=document.createElement("section");disputePanel.id="ownerLyricsDisputes";disputePanel.className="owner-admin-card";paymentsHost?.appendChild(disputePanel);}disputePanel.textContent="Lyrics dispute messages are temporarily unavailable."}
   const {data,error}=await client.from("ebook_seller_books").select("id,seller_id,title,author_name,category,subcategory,price,cover_path,manuscript_path,status,review_note,created_at,content_hash").order("created_at",{ascending:false}).limit(200);
   if(error)throw error;
   const rows=data||[];
   // Fingerprint every legacy published TXT manuscript before enabling auto-publish.
   const legacy=rows.filter(b=>b.status==="approved"&&!b.content_hash);
   for(const book of legacy){
    try{
     const signed=await client.storage.from("ebook-seller-files").createSignedUrl(book.manuscript_path,600);
     if(!signed.data?.signedUrl)continue;
     const response=await fetch(signed.data.signedUrl);if(!response.ok)continue;
     const normalized=(await response.text()).normalize("NFKC").replace(/^\\uFEFF/,"").toLocaleLowerCase().replace(/\\s+/g," ").trim();
     if(!normalized)continue;
     const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(normalized));
     const hash=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,"0")).join("");
     const saved=await client.rpc("ebook_admin_set_book_hash",{p_book_id:book.id,p_hash:hash});
     if(!saved.error)book.content_hash=hash;
    }catch(backfillError){console.warn("Could not fingerprint legacy book",book.id,backfillError);}
   }
   const ready=await client.rpc("ebook_admin_finish_duplicate_backfill");
   if(ready.error)console.warn("Duplicate scan readiness check:",ready.error.message);
   const sellerIds=[...new Set(rows.map(b=>b.seller_id).filter(Boolean))];let sellers=[];
   if(sellerIds.length){const result=await client.from("ebook_seller_profiles").select("id,seller_code,display_name,contact_email").in("id",sellerIds);if(result.error)throw result.error;sellers=result.data||[];}
   const sellerFor=id=>sellers.find(s=>s.id===id)||{};
   const render=async(book,mode)=>{
    const seller=sellerFor(book.seller_id);
    const cover=client.storage.from("ebook-seller-covers").getPublicUrl(book.cover_path).data.publicUrl;
    const signed=await client.storage.from("ebook-seller-files").createSignedUrl(book.manuscript_path,600);
    const manuscript=signed.data?.signedUrl||"";
    let actions="";
    if(mode==="pending")actions='<button type="button" data-owner-book="'+escapeHtml(book.id)+'" data-owner-status="approved">✓ Approve & Publish</button><button type="button" class="danger" data-owner-book="'+escapeHtml(book.id)+'" data-owner-status="rejected">Reject</button>';
    else if(mode==="published")actions='<button type="button" class="danger" data-owner-book="'+escapeHtml(book.id)+'" data-owner-status="suspended" data-owner-copyright="true">Copyright Takedown</button><button type="button" class="danger" data-owner-book="'+escapeHtml(book.id)+'" data-owner-status="suspended">Remove Book</button>';
    else actions='<button type="button" data-owner-book="'+escapeHtml(book.id)+'" data-owner-status="approved">Restore & Publish</button>';
    return '<article class="owner-book-row"><img class="owner-book-cover" src="'+escapeHtml(cover)+'" alt="'+escapeHtml(book.title)+' cover"><div class="owner-book-info"><b>'+escapeHtml(book.title)+'</b><small>'+escapeHtml(book.author_name)+' · '+escapeHtml(book.category)+(book.language?" · "+escapeHtml(book.language):"")+(book.subcategory?' / '+escapeHtml(book.subcategory):'')+' · '+inr(book.price)+'</small><small>Seller: '+escapeHtml(seller.display_name||"Creator")+' · '+escapeHtml(seller.seller_code||"")+' · '+escapeHtml(seller.contact_email||"")+'</small><small>Status: '+escapeHtml(book.status)+' · '+new Date(book.created_at).toLocaleDateString()+'</small>'+(book.review_note?'<small class="owner-review-note">Note: '+escapeHtml(book.review_note)+'</small>':'')+(manuscript?'<a class="owner-manuscript-link" href="'+escapeHtml(manuscript)+'" target="_blank" rel="noopener">Open manuscript ↗</a>':'<small>Manuscript file unavailable</small>')+'<div class="owner-book-actions">'+actions+'</div></div></article>';
   };
   const pending=rows.filter(b=>b.status==="pending"),published=rows.filter(b=>b.status==="approved"),removed=rows.filter(b=>["rejected","suspended"].includes(b.status));
   $("ownerPendingCount").textContent=String(pending.length);$("ownerPublishedCount").textContent=String(published.length);$("ownerRemovedCount").textContent=String(removed.length);
   $("ownerPendingBadge").textContent=String(pending.length);$("ownerPublishedBadge").textContent=String(published.length);$("ownerRemovedBadge").textContent=String(removed.length);
   const rendered=await Promise.all([Promise.all(pending.map(b=>render(b,"pending"))),Promise.all(published.map(b=>render(b,"published"))),Promise.all(removed.map(b=>render(b,"removed")))]);
   pendingHost.innerHTML=rendered[0].join("")||'<div class="owner-empty">No books waiting for review.</div>';
   publishedHost.innerHTML=rendered[1].join("")||'<div class="owner-empty">No published creator books.</div>';
   removedHost.innerHTML=rendered[2].join("")||'<div class="owner-empty">No removed or rejected books.</div>';
  }catch(error){
   const message=error?.message||"Could not load the owner panel.";
   [pendingHost,publishedHost,removedHost].forEach(el=>{if(el)el.textContent=message;});
   if(!paymentPanelHandled&&paymentsHost)paymentsHost.textContent=message;
   if($("ownerPaymentBadge"))$("ownerPaymentBadge").textContent="!";
   console.error("Owner admin load failed:",error);
  }
 }
 async function moderate(button){
  const status=button.dataset.ownerStatus,id=button.dataset.ownerBook,isCopyright=button.dataset.ownerCopyright==="true";
  const note=await window.EbookDialog.prompt(isCopyright?"Copyright takedown reason / notice reference (required):":"Optional review note:",isCopyright?"Copyright concern reported: ":"");
  if(note===null)return;
  if(isCopyright&&!note.trim()){await window.EbookDialog.alert("Add the copyright notice or reason before taking the book down.");return;}
  const message=status==="approved"?"Approve and publish this book?":isCopyright?"Confirm copyright takedown? This removes the book from the public catalogue and revokes existing access.":"Remove this book from the public catalogue and revoke existing access?";
  if(!await window.EbookDialog.confirm(message))return;
  button.disabled=true;
  try{
   const {client}=await ownerUser();
   const {error}=await client.rpc("ebook_admin_review_seller_book",{p_book_id:id,p_status:status,p_note:note.trim()});
   if(error)throw error;
   await window.EbookDialog.alert(status==="approved"?"Book approved and published.":isCopyright?"Copyright takedown completed.":"Book removed from the catalogue.");
   await load();
  }catch(error){await window.EbookDialog.alert(error.message||"Could not update this book.");}
  finally{button.disabled=false;}
 }
 async function reviewPayment(button){
  const id=button.dataset.ownerPayment,decision=button.dataset.paymentDecision;
  if(!id||!["verified","rejected"].includes(decision))return;
  const approved=decision==="verified";
  const message=approved?"Approve only after independently confirming the receipt, UTR and amount in the receiving UPI/bank account. This unlocks the book.":"Reject this payment request?";
  if(!await window.EbookDialog.confirm(message))return;
  button.disabled=true;
  try{
   const {client}=await ownerUser();
   const {error}=await client.rpc("ebook_admin_review_payment",{p_payment_id:id,p_decision:decision,p_note:approved?"Approved by owner after manual payment review.":"Rejected by owner after manual payment review."});
   if(error)throw error;
   await window.EbookDialog.alert(approved?"Payment approved. Book access activated.":"Payment rejected.");
   await load();
  }catch(error){await window.EbookDialog.alert(error.message||"Could not review this payment.");}
  finally{button.disabled=false;}
 }
 document.addEventListener("click",event=>{
  const target=event.target instanceof Element?event.target:event.target?.parentElement;
  if(!target)return;
  const adminTab=target.closest('[data-account-tab="admin"]');
  if(adminTab){event.preventDefault();event.stopImmediatePropagation();showPanel().then(ok=>{if(ok)load();});return;}
  const refresh=target.closest("#adminRefresh");
  if(refresh){event.preventDefault();event.stopImmediatePropagation();load();return;}
  if(target.closest("#adminSection")){
   const demoAction=target.closest("[data-intl-demo-id]");
   if(demoAction){
    event.preventDefault();event.stopImmediatePropagation();
    const ok=window.EbookInternationalPayment?.setDemoStatus(demoAction.dataset.intlDemoId,demoAction.dataset.intlDemoDecision);
    if(ok)window.EbookInternationalPayment.renderAdminQueue($("ownerInternationalDemoQueue"));
    return;
   }
   const paymentAction=target.closest("[data-owner-payment]");
   if(paymentAction){event.preventDefault();event.stopImmediatePropagation();reviewPayment(paymentAction);return;}
   const action=target.closest("[data-owner-book]");
   if(action){event.preventDefault();event.stopImmediatePropagation();moderate(action);}
  }
 },true);
 window.addEventListener("ebook:account-open",()=>{
  const protectedPanel=$("adminSection");if(protectedPanel){protectedPanel.hidden=true;protectedPanel.classList.remove("owner-authorized");}
  const tab=$("adminAccountTab");
  if(tab){const user=window.EbookAuth?.getClient?.();if(!user)tab.hidden=true;}
 });
})();