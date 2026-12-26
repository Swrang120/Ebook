/* EBOOK LEARN — International QR Payment & Owner Approval System
 * India Razorpay flow remains in app.js / razorpay-payment.js and is completely untouched.
 */
(function () {
  "use strict";

  const INTL_PAYMENT_OPTIONS = {
    USDT: {
      label: "USDT · Tron (TRC-20)",
      network: "Tron (TRC-20 Network)",
      qrImage: "IMG_20261226_094217.jpg",
      address: "TVCJRRc8wevQHngxUhktg2RK5iZGsKY2vX"
    },
    EUR: {
      label: "EUR · Base Network",
      network: "Base Network",
      qrImage: "IMG_20261226_094239.jpg",
      address: "0x44Cc3D698d57b31979C31aCd97d6b8719fF8bbcd"
    },
    BNB: {
      label: "BNB · BNB Chain (BEP-20)",
      network: "BNB Smart Chain (BEP-20)",
      qrImage: "IMG_20261226_094303.jpg",
      address: "0x44Cc3D698d57b31979C31aCd97d6b8719fF8bbcd"
    }
  };

  let region = "INDIA";
  let selectedOption = "USDT";
  let currentBook = null;

  const esc = (val) =>
    String(val ?? "").replace(/[&<>"']/g, (ch) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch])
    );

  const getFallbackQr = (addr) =>
    "https://qrserver.com" + encodeURIComponent(addr);

  function injectStyles() {
    if (document.getElementById("ebookIntlLiveStyles")) return;
    const style = document.createElement("style");
    style.id = "ebookIntlLiveStyles";
    style.textContent = `
      .ebook-intl-tabs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin: 12px 0; }
      .ebook-intl-tab { padding: 10px 6px; border-radius: 12px; border: 1px solid rgba(148,163,184,0.3); background: rgba(255,255,255,0.04); color: #cbd5e1; font-size: 12px; font-weight: 700; cursor: pointer; text-align: center; transition: all 0.2s; }
      .ebook-intl-tab.is-active { border-color: #6366f1; background: rgba(99,102,241,0.25); color: #ffffff; box-shadow: 0 4px 12px rgba(99,102,241,0.25); }
      .ebook-intl-qr-box { background: rgba(15,23,42,0.7); border: 1px solid rgba(148,163,184,0.25); border-radius: 16px; padding: 16px; text-align: center; margin-bottom: 12px; }
      .ebook-intl-qr-img { width: 170px; height: 170px; object-fit: contain; background: #ffffff; border-radius: 12px; padding: 6px; margin: 0 auto 10px; display: block; }
      .ebook-intl-addr-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; background: #0f172a; padding: 9px 12px; border-radius: 10px; border: 1px solid rgba(148,163,184,0.25); margin-top: 8px; }
      .ebook-intl-addr-row code { font-size: 11px; color: #f8fafc; word-break: break-all; text-align: left; }
      .ebook-intl-copy-btn { background: #6366f1; color: #ffffff; border: none; padding: 7px 12px; border-radius: 8px; font-size: 11px; font-weight: 700; cursor: pointer; white-space: nowrap; }
      .ebook-intl-price-box { background: rgba(255,255,255,0.05); border-radius: 12px; padding: 12px 14px; margin-bottom: 12px; font-size: 13px; color: #e2e8f0; }
      .ebook-intl-price-row { display: flex; justify-content: space-between; margin-bottom: 5px; }
      .ebook-intl-price-total { display: flex; justify-content: space-between; border-top: 1px solid rgba(148,163,184,0.25); padding-top: 8px; margin-top: 6px; font-size: 15px; font-weight: 700; color: #ffffff; }
      .ebook-intl-form { display: flex; flex-direction: column; gap: 8px; }
      .ebook-intl-form label { font-size: 12px; font-weight: 600; color: #cbd5e1; }
      .ebook-intl-form input { padding: 12px; border-radius: 10px; border: 1px solid rgba(148,163,184,0.35); background: #0f172a; color: #ffffff; font-size: 13px; }
      .ebook-intl-submit-btn { padding: 14px; border-radius: 12px; background: linear-gradient(135deg, #6366f1, #4f46e5); color: #ffffff; font-weight: 700; font-size: 14px; border: none; cursor: pointer; margin-top: 4px; }
      .ebook-intl-submit-btn:disabled { opacity: 0.6; cursor: not-allowed; }
      .ebook-intl-status { font-size: 12px; text-align: center; margin-top: 10px; line-height: 1.5; }
    `;
    document.head.appendChild(style);
  }

  function panelMarkup() {
    const opt = INTL_PAYMENT_OPTIONS[selectedOption];
    return `
      <section class="ebook-international-panel" id="ebookInternationalPanel" hidden aria-live="polite">
        <div class="ebook-intl-tabs" role="group" aria-label="Select international payment method">
          <button type="button" class="ebook-intl-tab is-active" data-intl-method="USDT">USDT<br><small style="font-weight:400;opacity:.8;">Tron</small></button>
          <button type="button" class="ebook-intl-tab" data-intl-method="EUR">EUR<br><small style="font-weight:400;opacity:.8;">Base</small></button>
          <button type="button" class="ebook-intl-tab" data-intl-method="BNB">BNB<br><small style="font-weight:400;opacity:.8;">BSC</small></button>
        </div>

        <div class="ebook-intl-qr-box">
          <strong id="ebookIntlOptionTitle" style="color:#fff;font-size:14px;display:block;margin-bottom:2px;">${esc(opt.label)}</strong>
          <small id="ebookIntlNetworkText" style="color:#94a3b8;font-size:11px;display:block;margin-bottom:10px;">${esc(opt.network)}</small>
          <img id="ebookIntlQrImg" class="ebook-intl-qr-img" src="${esc(opt.qrImage)}"
               onerror="this.onerror=null;this.src='${getFallbackQr(opt.address)}';" alt="International Payment QR Code" />
          <div class="ebook-intl-addr-row">
            <code id="ebookIntlWalletAddress">${esc(opt.address)}</code>
            <button type="button" id="ebookIntlCopyBtn" class="ebook-intl-copy-btn">Copy</button>
          </div>
        </div>

        <div class="ebook-intl-price-box" id="ebookIntlEstimate">
          <div class="ebook-intl-price-row"><span>Book price</span><strong id="ebookIntlBasePrice">₹0.00</strong></div>
          <div class="ebook-intl-price-row"><span>10% international processing fee</span><strong id="ebookIntlFeePrice">₹0.00</strong></div>
          <div class="ebook-intl-price-total"><span>Total payable (INR eq.)</span><strong id="ebookIntlTotalPrice">₹0.00</strong></div>
        </div>

        <form id="ebookIntlSubmitForm" class="ebook-intl-form">
          <label for="ebookIntlTxInput">Payment Transaction / Reference ID *</label>
          <input id="ebookIntlTxInput" name="reference" type="text" maxlength="120" autocomplete="off"
                 placeholder="Paste your Transaction ID / Hash here..." required />
          <button type="submit" id="ebookIntlSubmitBtn" class="ebook-intl-submit-btn">
            Submit Transaction ID for Approval →
          </button>
        </form>
        <p class="ebook-intl-status" id="ebookIntlStatus" role="status" style="color:#94a3b8;">
          Scan QR or copy address to pay. Your book unlocks once Admin verifies the Transaction ID.
        </p>
      </section>
    `;
  }

  function updateEstimate(modal, book) {
    currentBook = book || null;
    if (!modal) return;
    const base = Math.max(0, Number(book && book.price) || 0);
    const fee = Number((base * 0.10).toFixed(2));
    const total = Number((base + fee).toFixed(2));

    const baseEl = modal.querySelector("#ebookIntlBasePrice");
    const feeEl = modal.querySelector("#ebookIntlFeePrice");
    const totalEl = modal.querySelector("#ebookIntlTotalPrice");
    if (baseEl) baseEl.textContent = "₹" + base.toFixed(2);
    if (feeEl) feeEl.textContent = "₹" + fee.toFixed(2);
    if (totalEl) totalEl.textContent = "₹" + total.toFixed(2);
  }

  function refreshOptionUI(modal) {
    const panel = modal?.querySelector("#ebookInternationalPanel");
    if (!panel) return;
    const opt = INTL_PAYMENT_OPTIONS[selectedOption] || INTL_PAYMENT_OPTIONS.USDT;

    panel.querySelectorAll("[data-intl-method]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.intlMethod === selectedOption);
    });

    const titleEl = panel.querySelector("#ebookIntlOptionTitle");
    const netEl = panel.querySelector("#ebookIntlNetworkText");
    const imgEl = panel.querySelector("#ebookIntlQrImg");
    const addrEl = panel.querySelector("#ebookIntlWalletAddress");

    if (titleEl) titleEl.textContent = opt.label;
    if (netEl) netEl.textContent = opt.network;
    if (addrEl) addrEl.textContent = opt.address;
    if (imgEl) {
      imgEl.onerror = function () {
        this.onerror = null;
        this.src = getFallbackQr(opt.address);
      };
      imgEl.src = opt.qrImage;
    }
    updateEstimate(modal, currentBook);
  }

  function mount(modal) {
    if (!modal) return;
    injectStyles();

    const tabs = modal.querySelectorAll("[data-checkout-region]");
    const panel = modal.querySelector("#ebookInternationalPanel");
    const indiaMethods = modal.querySelector(".ebook-pay-methods");
    const trust = modal.querySelector(".ebook-pay-trust");
    const payButton = modal.querySelector("#razorpayBookPay");
    const form = panel?.querySelector("#ebookIntlSubmitForm");
    const statusEl = panel?.querySelector("#ebookIntlStatus");
    const copyBtn = panel?.querySelector("#ebookIntlCopyBtn");

    function selectRegion(next) {
      region = next === "INTERNATIONAL" ? "INTERNATIONAL" : "INDIA";
      tabs.forEach((tab) => {
        const active = tab.dataset.checkoutRegion === region;
        tab.classList.toggle("is-active", active);
        tab.setAttribute("aria-pressed", String(active));
      });
      const isIntl = region === "INTERNATIONAL";
      if (panel) panel.hidden = !isIntl;
      if (indiaMethods) indiaMethods.hidden = isIntl;
      if (trust) trust.hidden = isIntl;
      if (payButton) {
        payButton.hidden = isIntl;
        payButton.disabled = isIntl;
      }
      if (isIntl) refreshOptionUI(modal);
    }

    tabs.forEach((tab) => {
      if (tab.dataset.intlBound === "true") return;
      tab.dataset.intlBound = "true";
      tab.addEventListener("click", () => selectRegion(tab.dataset.checkoutRegion));
    });

    panel?.querySelectorAll("[data-intl-method]").forEach((btn) => {
