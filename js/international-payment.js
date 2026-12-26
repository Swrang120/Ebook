/* Isolated International checkout preview. Non-functional demo only. */
(function(){
  "use strict";
  const markup = "   <section class=\"ebook-international-panel\" id=\"ebookInternationalPanel\" hidden aria-label=\"International payment preview\">\n    <div class=\"ebook-international-options\" role=\"group\" aria-label=\"Upcoming international options\">\n     <button type=\"button\" class=\"ebook-international-option is-selected\" data-international-demo=\"1\" aria-pressed=\"true\"><strong>Option 1</strong><small>International provider</small><span>UPCOMING</span></button>\n     <button type=\"button\" class=\"ebook-international-option\" data-international-demo=\"2\" aria-pressed=\"false\"><strong>Option 2</strong><small>International provider</small><span>UPCOMING</span></button>\n     <button type=\"button\" class=\"ebook-international-option\" data-international-demo=\"3\" aria-pressed=\"false\"><strong>Option 3</strong><small>International provider</small><span>UPCOMING</span></button>\n    </div>\n    <div class=\"ebook-international-preview\" aria-live=\"polite\">\n     <div class=\"ebook-international-qr-placeholder\" role=\"img\" aria-label=\"Non-functional QR preview placeholder\"><span class=\"qr-placeholder-mark\">▦</span><b>QR PREVIEW</b><small>Coming soon</small></div>\n     <div class=\"ebook-international-preview-details\"><strong id=\"ebookInternationalSelected\">Option 1 selected</strong><span>Payment network and receiving details are not configured.</span><button type=\"button\" disabled aria-disabled=\"true\">Address unavailable</button></div>\n    </div>\n    <div class=\"ebook-international-breakdown\"><div><span>Book price</span><strong id=\"ebookInternationalBase\">—</strong></div><div><span>10% estimated fee</span><strong id=\"ebookInternationalAdjustment\">—</strong></div></div>\n    <div class=\"ebook-international-estimate\"><span>Estimated payable · INR preview</span><strong id=\"ebookInternationalEstimate\">—</strong></div>\n    <p class=\"ebook-international-status\" role=\"status\">International checkout is coming soon. This preview cannot receive payments, submit references, or unlock books.</p>\n   </section>";
  let region = "INDIA";
  function updateEstimate(modal,book){
    const base=Math.max(0,Number(book && book.price)||0),fee=base*0.10,total=base+fee;
    const set=(selector,value)=>{const el=modal.querySelector(selector);if(el)el.textContent=value;};
    set("#ebookInternationalBase","₹"+base.toFixed(2));
    set("#ebookInternationalAdjustment","₹"+fee.toFixed(2));
    set("#ebookInternationalEstimate","₹"+total.toFixed(2));
  }
  function mount(modal,getBook){
    const tabs=[...modal.querySelectorAll("[data-checkout-region]")],panel=modal.querySelector("#ebookInternationalPanel"),methods=modal.querySelector(".ebook-pay-methods"),trust=modal.querySelector(".ebook-pay-trust"),pay=modal.querySelector("#razorpayBookPay");
    const setRegion=value=>{
      region=value==="INTERNATIONAL"?"INTERNATIONAL":"INDIA";
      tabs.forEach(tab=>{const active=tab.dataset.checkoutRegion===region;tab.classList.toggle("is-active",active);tab.setAttribute("aria-pressed",String(active));});
      const intl=region==="INTERNATIONAL";
      if(panel)panel.hidden=!intl;if(methods)methods.hidden=intl;if(trust)trust.hidden=intl;
      if(pay){pay.disabled=intl;pay.textContent=intl?"International payments unavailable":"Pay securely with Razorpay →";}
      if(intl)updateEstimate(modal,getBook());
      const feedback=modal.querySelector("#paymentFeedback");if(feedback)feedback.textContent=intl?"Preview only. International checkout is not active yet.":"";
    };
    tabs.forEach(tab=>tab.addEventListener("click",()=>setRegion(tab.dataset.checkoutRegion)));
    modal.querySelectorAll("[data-international-demo]").forEach(option=>option.addEventListener("click",()=>{
      const selected=option.dataset.internationalDemo;
      modal.querySelectorAll("[data-international-demo]").forEach(button=>{const active=button===option;button.classList.toggle("is-selected",active);button.setAttribute("aria-pressed",String(active));});
      const label=modal.querySelector("#ebookInternationalSelected");if(label)label.textContent="Option "+selected+" selected";
    }));
    setRegion("INDIA");
  }
  window.EbookInternationalPayment={panelMarkup:()=>markup,mount,updateEstimate,getRegion:()=>region};
})();