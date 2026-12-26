/* EBOOK LEARN — International checkout compatibility module
 * Keeps checkout initialization stable. India Razorpay remains in its own module.
 * International payment setup is intentionally not activated in this compatibility layer.
 */
(function () {
  "use strict";

  let region = "INDIA";

  function panelMarkup() {
    return '<section class="ebook-international-panel" id="ebookInternationalPanel" hidden aria-live="polite"><p class="ebook-intl-status">International checkout is being configured.</p></section>';
  }

  function updateEstimate() {
    // No-op: this compatibility layer does not calculate or initiate payments.
  }

  function mount(modal) {
    if (!modal) return;
    const tabs = modal.querySelectorAll("[data-checkout-region]");
    const panel = modal.querySelector("#ebookInternationalPanel");
    const indiaMethods = modal.querySelector(".ebook-pay-methods");
    const trust = modal.querySelector(".ebook-pay-trust");
    const payButton = modal.querySelector("#razorpayBookPay");

    function selectRegion(next) {
      region = next === "INTERNATIONAL" ? "INTERNATIONAL" : "INDIA";
      const isInternational = region === "INTERNATIONAL";
      tabs.forEach((tab) => {
        const active = tab.dataset.checkoutRegion === region;
        tab.classList.toggle("is-active", active);
        tab.setAttribute("aria-pressed", String(active));
      });
      if (panel) panel.hidden = !isInternational;
      if (indiaMethods) indiaMethods.hidden = isInternational;
      if (trust) trust.hidden = isInternational;
      if (payButton) {
        payButton.hidden = isInternational;
        payButton.disabled = isInternational;
      }
    }

    tabs.forEach((tab) => {
      if (tab.dataset.intlBound === "true") return;
      tab.dataset.intlBound = "true";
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
