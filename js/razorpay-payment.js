/* EBOOK LEARN — India Razorpay checkout core.
 * Server order creation and signature verification remain in the
 * Supabase razorpay-checkout Edge Function.
 * This module intentionally exposes no secret keys.
 */
(function () {
 "use strict";
 let dependencies={getClient:()=>null,getUser:async()=>null};
 function loadRazorpaySdk(){
 if(window.Razorpay)return Promise.resolve(window.Razorpay);
 if(window.razorpaySdkPromise)return window.razorpaySdkPromise;
 window.razorpaySdkPromise=new Promise((resolve,reject)=>{
  const script=document.createElement("script");
  script.src="https://checkout.razorpay.com/v1/checkout.js";
  script.onload=()=>window.Razorpay?resolve(window.Razorpay):reject(new Error("Razorpay checkout could not start."));
  script.onerror=()=>reject(new Error("Razorpay checkout script could not load. Check your internet connection."));
  document.head.appendChild(script);
 });
 return window.razorpaySdkPromise;
}
async function startRazorpayCheckout(purpose,details,feedback,button,onPaid){
 const client=dependencies.getClient(),user=await dependencies.getUser();
 if(!client||!user)throw new Error("Please sign in again.");
 const original=button?.textContent||"Pay securely with Razorpay";
 if(button){button.disabled=true;button.textContent="Preparing secure checkout…";}
 if(feedback)feedback.textContent="";
 try{
  const {data:order,error}=await client.functions.invoke("razorpay-checkout",{body:{action:"create_order",purpose,...details}});
  if(error){let detail=error.message||"Could not create payment order.";try{const response=error.context;if(response&&typeof response.json==="function"){const body=await response.clone().json();if(body?.error)detail=body.error;}}catch{}throw new Error(detail);}
  if(!order?.keyId||!order?.orderId)throw new Error(order?.error||"Secure payment order was not created. Please check your login and try again.");
  const RazorpayCheckout=await loadRazorpaySdk();
  return await new Promise((resolve,reject)=>{
   let settled=false;
   const finish=async response=>{
    if(settled)return;settled=true;
    try{
     if(button)button.textContent="Verifying payment securely…";
     const {data:verified,error:verifyError}=await client.functions.invoke("razorpay-checkout",{body:{action:"verify_payment",razorpay_order_id:response.razorpay_order_id,razorpay_payment_id:response.razorpay_payment_id,razorpay_signature:response.razorpay_signature}});
     if(verifyError){let detail=verifyError.message||"Payment verification failed.";try{const response=verifyError.context;if(response&&typeof response.json==="function"){const body=await response.clone().json();if(body?.error)detail=body.error;}}catch{}throw new Error(detail);}
     if(!verified?.ok)throw new Error(verified?.error||"Payment has not been verified. Access remains locked.");
     if(feedback)feedback.textContent="Payment verified successfully.";
     if(typeof onPaid==="function")await onPaid(verified);
     resolve(verified);
    }catch(error){if(feedback)feedback.textContent=error.message||"Payment verification failed. No access was granted.";reject(error);}
    finally{if(button){button.disabled=false;button.textContent=original;}}
   };
   const checkout=new RazorpayCheckout({
    key:order.keyId,amount:order.amount,currency:order.currency,order_id:order.orderId,
    name:"EBOOK LEARN",description:order.description,
    image:"https://ebooklearn.us.cc/ebook-marketplace-logo.png", // Canonical absolute HTTPS URL avoids route/WebView base-path resolution issues.
    prefill:(()=>{
     const metadata=user.user_metadata||{},identity=user.identities?.[0]?.identity_data||{};
     const name=String(metadata.full_name||metadata.name||identity.full_name||identity.name||"").trim().slice(0,80);
     const rawContact=String(metadata.mobile||metadata.phone||user.phone||"").replace(/[^0-9]/g,"");
     const contact=/^(?:91)?[6-9][0-9]{9}$/.test(rawContact)?rawContact:"";
     return {name,email:user.email||"",...(contact?{contact}:{})};
    })(),
    theme:{color:"#4f46e5"},
    // Hide deprecated UPI Collect so Razorpay can offer supported UPI flows.
    // Mobile-web UPI QR must also be enabled for this merchant by Razorpay.
    config:{display:{hide:[{method:"upi",flows:["collect"]}]}},
    handler:finish,
    modal:{ondismiss:()=>{if(!settled){settled=true;if(button){button.disabled=false;button.textContent=original;}if(feedback)feedback.textContent="Checkout closed. No book or seller access was granted.";resolve(null);}}}
   });
   checkout.on("payment.failed",event=>{
    if(settled)return;
    settled=true;
    if(feedback)feedback.textContent=event?.error?.description||"Payment was not completed. Please retry.";
    if(button){button.disabled=false;button.textContent=original;}
    // Finish this attempt so the caller is not left waiting forever.
    // The user can close the Razorpay sheet and safely retry from the checkout.
    resolve(null);
   });
   checkout.open();
  });
 }catch(error){
  if(button){button.disabled=false;button.textContent=original;}
  if(feedback)feedback.textContent=error.message||"Razorpay checkout could not start.";
  throw error;
 }
}
 function configure(next){dependencies={...dependencies,...(next||{})};}
 window.EbookRazorpayPayment={configure,loadSdk:loadRazorpaySdk,start:startRazorpayCheckout};
})();
