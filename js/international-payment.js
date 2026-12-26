/* EBOOK LEARN — International checkout preview.
 * Non-functional preview only: no wallet addresses, QR payment destinations,
 * transaction-reference submission, external transfer, or book-unlock path.
 * India Razorpay is handled separately by razorpay-payment.js.
 */
(function () {
 "use strict";
 const OPTIONS=[
  {key:"option_1",label:"International Option 1",network:"Coming soon"},
  {key:"option_2",label:"International Option 2",network:"Coming soon"},
  {key:"option_3",label:"International Option 3",network:"Coming soon"}
 ];
 let region="INDIA",selectedKey=OPTIONS[0].key;
 const esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
 const markup=`
 <section class="ebook-international-panel" id="ebookInternationalPanel" hidden aria-label="International payment preview">
  <div class="ebook-international-options" role="group" aria-label="International options">
   ${OPTIONS.map((o,i)=>`<button type="button" class="ebook-international-option ${i===0?"is-selected":""}" data-intl-option="${o.key}" aria-pressed="${i===0}"><strong>${esc(o.label)}</strong><small>${esc(o.network)}</small><span>UPCOMING</span></button>`).join("")}
  </div>
  <div class="ebook-international-preview">
   <div class="ebook-international-qr-placeholder" aria-label="Non-functional QR placeholder"><span class="qr-placeholder-mark">▦</span><b>QR PREVIEW</b><small>Not scannable</small></div>
   <div class="ebook-international-preview-details"><strong id="ebookInternationalSelected">${OPTIONS[0].label}</strong><span>International payment setup is not available yet.</span><button type="button" disabled>Coming Soon</button></div>
  </div>
  <div class="ebook-international-breakdown"><div><span>Book price</span><strong id="ebookInternationalBase">—</strong></div><div><span>10% estimated fee</span><strong id="ebookInternationalAdjustment">—</strong></div></div>
  <div class="ebook-international-estimate"><span>Indicative total · INR</span><strong id="ebookInternationalEstimate">—</strong></div>
  <p class="ebook-international-status" role="status">International checkout is coming soon. This preview cannot accept payments, references, or unlock books.</p>
 </section>`;
 function updateEstimate(modal,book){
  const base=Math.max(0,Number(book?.price)||0),fee=Number((base*.10).toFixed(2));
  const a=modal.querySelector("#ebookInternationalBase"),b=modal.querySelector("#ebookInternationalAdjustment"),c=modal.querySelector("#ebookInternationalEstimate");
  if(a)a.textContent="₹"+base.toFixed(2);if(b)b.textContent="₹"+fee.toFixed(2);if(c)c.textContent="₹"+(base+fee).toFixed(2);
 }
 function mount(modal,getBook){
  const style=document.createElement("style");
  style.textContent=`.ebook-international-options{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px;margin:4px 0 14px}.ebook-international-option{display:flex;flex-direction:column;align-items:flex-start;gap:5px;min-height:88px;padding:12px;border:1px solid rgba(148,163,184,.25);border-radius:14px;background:rgba(255,255,255,.04);color:inherit;text-align:left;cursor:pointer}.ebook-international-option.is-selected{border-color:#818cf8;background:rgba(99,102,241,.12)}.ebook-international-option strong{font-size:13px}.ebook-international-option small,.ebook-international-option span{font-size:10px;opacity:.72}.ebook-international-preview{display:flex;align-items:center;gap:15px;padding:14px;border:1px solid rgba(148,163,184,.2);border-radius:16px;margin-bottom:14px}.ebook-international-qr-placeholder{width:112px;height:112px;flex:0 0 112px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;border:1px dashed rgba(148,163,184,.55);border-radius:12px}.qr-placeholder-mark{font-size:30px}.ebook-international-preview-details{display:flex;min-width:0;flex-direction:column;gap:8px}.ebook-international-preview-details button{align-self:flex-start;padding:8px 11px;border-radius:9px}.ebook-international-status{font-size:12px;line-height:1.5}@media(max-width:420px){.ebook-international-options{gap:6px}.ebook-international-option{padding:9px;min-height:82px}.ebook-international-qr-placeholder{width:94px;height:94px;flex-basis:94px}}`;
  document.head.appendChild(style);
  const tabs=[...modal.querySelectorAll("[data-checkout-region]")],panel=modal.querySelector("#ebookInternationalPanel"),methods=modal.querySelector(".ebook-pay-methods"),trust=modal.querySelector(".ebook-pay-trust"),pay=modal.querySelector("#razorpayBookPay");
  const setRegion=value=>{region=value==="INTERNATIONAL"?"INTERNATIONAL":"INDIA";tabs.forEach(t=>{const active=t.dataset.checkoutRegion===region;t.classList.toggle("is-active",active);t.setAttribute("aria-pressed",String(active));});const intl=region==="INTERNATIONAL";if(panel)panel.hidden=!intl;if(methods)methods.hidden=intl;if(trust)trust.hidden=intl;if(pay){pay.hidden=intl;pay.disabled=intl;}if(intl)updateEstimate(modal,getBook?.());const feedback=modal.querySelector("#paymentFeedback");if(feedback)feedback.textContent=intl?"International preview only. No payments are accepted.":"";};
  tabs.forEach(t=>t.addEventListener("click",()=>setRegion(t.dataset.checkoutRegion)));
  modal.querySelectorAll("[data-intl-option]").forEach(btn=>btn.addEventListener("click",()=>{selectedKey=btn.dataset.intlOption;modal.querySelectorAll("[data-intl-option]").forEach(item=>{const active=item===btn;item.classList.toggle("is-selected",active);item.setAttribute("aria-pressed",String(active));});const label=OPTIONS.find(o=>o.key===selectedKey)?.label;const output=modal.querySelector("#ebookInternationalSelected");if(output)output.textContent=label;}));
  setRegion("INDIA");
 }
 window.EbookInternationalPayment={panelMarkup:()=>markup,mount,updateEstimate,getRegion:()=>region,setStoreAdapter:()=>{},getPurchaseRequests:()=>[],setRequestStatus:()=>[]};
})();
