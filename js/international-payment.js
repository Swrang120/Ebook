/* EBOOK LEARN — safe international display module.
 * International checkout is unavailable. India checkout remains in app.js/Razorpay.
 */
(function () {
  "use strict";
  let region = "INDIA";

  function panelMarkup() {
    return '<section class="ebook-international-panel" id="ebookInternationalPanel" hidden aria-live="polite">' +
      '<div class="ebook-international-estimate"><strong>International payments unavailable</strong>' +
      '<p>Only the India · INR checkout is currently available. No international payment will be requested.</p></div></section>';
  }

  function updateEstimate(modal, book) {
    if (!modal) return;
    const panel = modal.querySelector("#ebookInternationalPanel");
    if (panel) {
      const amount = Number(book && book.price);
      const note = panel.querySelector(".ebook-international-estimate");
      if (note && Number.isFinite(amount)) {
        note.innerHTML = '<strong>International payments unavailable</strong><p>Book price: ₹' +
          amount.toFixed(2) + '. This is display information only; international checkout is disabled.</p>';
      }
    }
  }

  function mount(modal) {
    if (!modal) return;
    const tabs = modal.querySelectorAll("[data-checkout-region]");
    const panel = modal.querySelector("#ebookInternationalPanel");
    const indiaMethods = modal.querySelector(".ebook-pay-methods");
    const trust = modal.querySelector(".ebook-pay-trust");
    const payButton = modal.querySelector("#razorpayBookPay");

    function select(next) {
      region = next === "INTERNATIONAL" ? "INTERNATIONAL" : "INDIA";
      tabs.forEach(tab => {
        const active = tab.dataset.checkoutRegion === region;
        tab.classList.toggle("is-active", active);
        tab.setAttribute("aria-pressed", String(active));
      });
      if (panel) panel.hidden = region !== "INTERNATIONAL";
      if (indiaMethods) indiaMethods.hidden = region === "INTERNATIONAL";
      if (trust) trust.hidden = region === "INTERNATIONAL";
      if (payButton) {
        payButton.disabled = region === "INTERNATIONAL";
        payButton.textContent = region === "INTERNATIONAL"
          ? "International checkout unavailable"
          : "Pay securely with Razorpay →";
      }
    }

    tabs.forEach(tab => {
      if (tab.dataset.intlBound === "true") return;
      tab.dataset.intlBound = "true";
      tab.addEventListener("click", () => select(tab.dataset.checkoutRegion));
    });
    select("INDIA");
  }

  window.EbookInternationalPayment = {
    panelMarkup,
    mount,
    updateEstimate,
    getRegion: () => region
  };
})();
