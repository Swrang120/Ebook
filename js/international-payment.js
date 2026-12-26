/* EBOOK LEARN — International checkout DEMO only.
 * No money is collected, no reference is verified, and no book access is granted.
 * India checkout remains in app.js / razorpay-payment.js and is not modified here.
 */
(function () {
  "use strict";
  const INTL_QR_SLOTS = {
    USD: { label: "USD · US Dollar ($)", qrImage: "", accountDetails: "" },
    EUR: { label: "EUR · Euro (€)", qrImage: "", accountDetails: "" },
    GBP: { label: "GBP · British Pound (£)", qrImage: "", accountDetails: "" }
  };
  let region = "INDIA";
  let currentBook = null;
  const demoRequests = [];
  const money = (value, currency) => new Intl.NumberFormat("en-US", {
    style: "currency", currency, maximumFractionDigits: 2
  }).format(value);

  function panelMarkup() {
    return '<section class="ebook-international-panel" id="ebookInternationalPanel" hidden aria-live="polite">' +
      '<div class="ebook-intl-demo-banner"><b>DEMO / TESTING MODE</b><span>No real payment is accepted. Submissions stay in this browser session and never unlock a book.</span></div>' +
      '<label for="ebookIntlCurrency">Display currency</label><select id="ebookIntlCurrency">' +
      '<option value="USD">USD · US Dollar ($)</option><option value="EUR">EUR · Euro (€)</option><option value="GBP">GBP · British Pound (£)</option></select>' +
      '<div class="ebook-international-estimate" id="ebookIntlEstimate"><strong>Preview only</strong></div>' +
      '<div class="ebook-intl-slot-preview" id="ebookIntlSlotPreview">QR image and account details are intentionally blank until configured.</div>' +
      '<form id="ebookIntlDemoForm" class="ebook-intl-demo-form"><label for="ebookIntlDemoReference">Test reference (demo only)</label>' +
      '<input id="ebookIntlDemoReference" name="reference" maxlength="80" autocomplete="off" placeholder="Enter a sample reference for UI testing" required>' +
      '<button type="submit">Add demo request to test queue</button></form>' +
      '<p class="ebook-international-disclaimer">This is a non-payment prototype. Do not enter real banking or transaction information.</p>' +
      '<p class="ebook-international-status" id="ebookIntlDemoStatus" role="status"></p></section>';
  }

  function updateEstimate(modal, book) {
    currentBook = book || null;
    if (!modal) return;
    const panel = modal.querySelector("#ebookInternationalPanel");
    if (!panel) return;
    const currency = panel.querySelector("#ebookIntlCurrency")?.value || "USD";
    const amount = Number(book && book.price);
    const estimate = panel.querySelector("#ebookIntlEstimate");
    if (estimate) estimate.innerHTML = '<strong>' + (Number.isFinite(amount) ? money(amount, currency) : "Preview only") + '</strong><span>Illustrative display only · no conversion or charge</span>';
  }

  function refreshSlot(modal) {
    const panel = modal?.querySelector("#ebookInternationalPanel");
    if (!panel) return;
    const currency = panel.querySelector("#ebookIntlCurrency")?.value || "USD";
    const slot = INTL_QR_SLOTS[currency];
    const preview = panel.querySelector("#ebookIntlSlotPreview");
    if (!preview) return;
    const qr = slot.qrImage ? '<img src="' + slot.qrImage.replace(/["<>]/g, "") + '" alt="Demo QR preview">' : "";
    const details = slot.accountDetails ? '<p>' + slot.accountDetails.replace(/[&<>"]/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[ch])) + '</p>' : '<p>Account details: intentionally blank</p>';
    preview.innerHTML = qr + details + '<small>Editable configuration slot · no payment destination is active.</small>';
    updateEstimate(modal, currentBook);
  }

  function mount(modal) {
    if (!modal) return;
    const tabs = modal.querySelectorAll("[data-checkout-region]");
    const panel = modal.querySelector("#ebookInternationalPanel");
    const indiaMethods = modal.querySelector(".ebook-pay-methods");
    const trust = modal.querySelector(".ebook-pay-trust");
    const payButton = modal.querySelector("#razorpayBookPay");
    const form = panel?.querySelector("#ebookIntlDemoForm");
    const currencySelect = panel?.querySelector("#ebookIntlCurrency");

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
        payButton.textContent = region === "INTERNATIONAL" ? "International demo only" : "Pay securely with Razorpay →";
      }
      if (region === "INTERNATIONAL") refreshSlot(modal);
    }

    tabs.forEach(tab => {
      if (tab.dataset.intlBound === "true") return;
      tab.dataset.intlBound = "true";
      tab.addEventListener("click", () => select(tab.dataset.checkoutRegion));
    });
    currencySelect?.addEventListener("change", () => refreshSlot(modal));
    form?.addEventListener("submit", event => {
      event.preventDefault();
      const reference = String(new FormData(form).get("reference") || "").trim();
      if (!reference) return;
      if (demoRequests.some(item => item.reference.toLowerCase() === reference.toLowerCase())) {
        panel.querySelector("#ebookIntlDemoStatus").textContent = "This demo reference already exists in this session.";
        return;
      }
      demoRequests.unshift({
        id: "demo-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7),
        reference, currency: currencySelect?.value || "USD",
        bookTitle: currentBook?.title || "Demo book",
        amount: Number(currentBook?.price) || 0,
        status: "pending_admin_approval",
        createdAt: new Date().toISOString()
      });
      form.reset();
      panel.querySelector("#ebookIntlDemoStatus").textContent = "Demo request added to the in-session test queue. No payment or access change occurred.";
    });
    select("INDIA");
  }

  function getDemoRequests() { return demoRequests.map(item => ({ ...item })); }
  function setDemoStatus(id, status) {
    if (!["approved_demo", "rejected_demo"].includes(status)) return false;
    const item = demoRequests.find(row => row.id === id);
    if (!item || item.status !== "pending_admin_approval") return false;
    item.status = status;
    return true;
  }
  function renderAdminQueue(host) {
    if (!host) return;
    const rows = getDemoRequests();
    const escape = value => String(value ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
    host.innerHTML = rows.length ? rows.map(item =>
      '<article class="owner-payment-row"><div class="owner-payment-main"><b>' + escape(item.bookTitle) + '</b>' +
      '<small>' + escape(item.currency) + ' · display amount ' + escape(item.amount.toFixed(2)) + ' · TEST ONLY</small>' +
      '<small>Demo reference: ' + escape(item.reference) + ' · ' + escape(new Date(item.createdAt).toLocaleString()) + '</small>' +
      '<small>Status: ' + escape(item.status) + ' · No payment verification / no book unlock</small>' +
      (item.status === "pending_admin_approval" ? '<div class="owner-book-actions"><button type="button" data-intl-demo-id="' + escape(item.id) + '" data-intl-demo-decision="approved_demo">✓ Simulate approve</button><button type="button" class="danger" data-intl-demo-id="' + escape(item.id) + '" data-intl-demo-decision="rejected_demo">Simulate reject</button></div>' : '') +
      '</div></article>'
    ).join("") : '<div class="owner-empty">No demo requests in this browser session.</div>';
  }

  window.EbookInternationalPayment = {
    panelMarkup, mount, updateEstimate,
    getRegion: () => region,
    getDemoRequests,
    setDemoStatus,
    renderAdminQueue,
    getConfig: () => INTL_QR_SLOTS
  };
})();