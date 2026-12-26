/* EBOOK LEARN — International checkout compatibility module
 * Keeps the checkout API available so the Buy modal can initialize.
 * India Razorpay remains handled separately by razorpay-payment.js.
 * International payment processing is not enabled in this module.
 */
(function () {
  "use strict";

  let region = "INDIA";

  function panelMarkup() {
    return '<section id="ebookInternationalPanel" class="ebook-international-panel" hidden aria-label="International checkout"><p role="status">International checkout is currently unavailable.</p></section>';
  }

  function updateEstimate() {
    // No payment estimate is calculated while International checkout is unavailable.
  }

  function mount(modal) {
    if (!modal) return;

    const panel = modal.querySelector("#ebookInternationalPanel");
    const tabs = modal.querySelectorAll("[data-checkout-region]");
    const indiaMethods = modal.querySelector(".ebook-pay-methods");
    const trust = modal.querySelector(".ebook-pay-trust");
    const razorpayButton = modal.querySelector("#razorpayBookPay");

    function selectRegion(value) {
      region = value === "INTERNATIONAL" ? "INTERNATIONAL" : "INDIA";
      const international = region === "INTERNATIONAL";

      tabs.forEach((tab) => {
        const active = tab.dataset.checkoutRegion === region;
        tab.classList.toggle("is-active", active);
        tab.setAttribute("aria-pressed", String(active));
      });

      if (panel) panel.hidden = !international;
      if (indiaMethods) indiaMethods.hidden = international;
      if (trust) trust.hidden = international;
      if (razorpayButton) {
        razorpayButton.hidden = international;
        razorpayButton.disabled = international;
      }
    }

    tabs.forEach((tab) => {
      if (tab.dataset.intlCompatibilityBound === "true") return;
      tab.dataset.intlCompatibilityBound = "true";
      tab.addEventListener("click", () => selectRegion(tab.dataset.checkoutRegion));
    });

    selectRegion(region);
  }

  function getRegion() {
    return region;
  }

  window.EbookInternationalPayment = {
    panelMarkup,
    mount,
    updateEstimate,
    getRegion
  };
})();
