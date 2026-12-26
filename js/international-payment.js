/* EBOOK LEARN — International QR checkout & manual admin approval (FIXED)
 * India Razorpay is handled separately by razorpay-payment.js and is untouched.
 */
(function () {
  "use strict";

  // यदि आपने इमेज GitHub पर डाली है तो यहाँ पूरा Raw URL डालें, अन्यथा वेबसाइट का पाथ दें
  const OPTIONS = [
    {
      key: "usdt_tron",
      label: "USDT (Tron)",
      network: "Tron (TRC20)",
      qrImage: "https://githubusercontent.com",
      address: "TVCJRRc8wevQHngxUhktg2RK5iZGsKY2vX",
    },
    {
      key: "eur_base",
      label: "EUR (Base)",
      network: "Base Network",
      qrImage: "https://githubusercontent.com",
      address: "0x44Cc3D698d57b31979C31aCd97d6b8719fF8bbcd",
    },
    {
      key: "bnb_chain",
      label: "BNB (BSC)",
      network: "BNB Smart Chain (BEP20)",
      qrImage: "https://githubusercontent.com",
      address: "0x44Cc3D698d57b31979C31aCd97d6b8719fF8bbcd",
    },
  ];

  const STORAGE_KEY = "ebook_intl_purchase_requests_v1";
  let region = "INDIA";
  let selectedKey = OPTIONS[0].key;
  let customStore = null;

  const esc = (s) =>
    String(s ?? "").replace(/[&<>"]/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])
    );

  const getOption = (key) => OPTIONS.find((o) => o.key === key) || OPTIONS[0];

  // यदि GitHub इमेज लोड होने में कोई देरी हो तो एड्रेस से तुरंत स्कैन करने योग्य QR बनाएगा
  const getFallbackQrUrl = (address) =>
    `https://qrserver.com{encodeURIComponent(address)}`;

  function readLocalRequests() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function writeLocalRequests(list) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    } catch {}
  }

  async function isDuplicateRef(referenceId) {
    const normalized = referenceId.trim().toLowerCase();
    if (customStore && typeof customStore.isReferenceUsed === "function") {
      return Boolean(await customStore.isReferenceUsed(referenceId.trim()));
    }
    return readLocalRequests().some(
      (r) => String(r.referenceId || "").trim().toLowerCase() === normalized
    );
  }

  async function saveRequest(record) {
    if (customStore && typeof customStore.createPurchaseRequest === "function") {
      return customStore.createPurchaseRequest(record);
    }
    const list = readLocalRequests();
    list.unshift(record);
    writeLocalRequests(list);
    return record;
  }

  const first = OPTIONS[0];
  const markup = `
 <section class="ebook-international-panel" id="ebookInternationalPanel" hidden aria-label="International QR payment">
  <div class="ebook-international-options" role="group" aria-label="International payment options">
   ${OPTIONS.map(
     (o, i) =>
       `<button type="button" class="ebook-international-option ${
         i === 0 ? "is-selected" : ""
       }" data-intl-option="${o.key}" aria-pressed="${
         i === 0
       }"><strong>${esc(o.label)}</strong><small>${esc(o.network)}</small></button>`
   ).join("")}
  </div>
  <div class="ebook-international-preview" aria-live="polite">
   <img id="ebookInternationalQrImg" src="${esc(first.qrImage)}" 
        onerror="this.onerror=null; this.src='${getFallbackQrUrl(first.address)}';"
        alt="${esc(first.label)} QR Code" class="ebook-international-qr-img" />
   <div class="ebook-international-preview-details">
    <strong id="ebookInternationalSelected" style="color:#ffffff;font-size:15px;">${esc(first.label)}</strong>
    <span id="ebookInternationalNetwork" style="color:#94a3b8;font-size:12px;">Network: ${esc(first.network)}</span>
    <div class="ebook-international-address-row">
     <code id="ebookInternationalAddress">${esc(first.address)}</code>
     <button type="button" id="ebookInternationalCopyBtn">Copy Address</button>
    </div>
   </div>
  </div>
  <div class="ebook-international-breakdown">
    <div><span>Book price</span><strong id="ebookInternationalBase">—</strong></div>
    <div><span>10% international fee</span><strong id="ebookInternationalAdjustment">—</strong></div>
  </div>
  <div class="ebook-international-estimate">
    <span>Estimated payable · INR</span><strong id="ebookInternationalEstimate">—</strong>
  </div>
  <form id="ebookInternationalRefForm" class="ebook-international-ref-form">
   <label for="ebookInternationalRefInput">Enter Payment Transaction / Reference ID *</label>
   <input id="ebookInternationalRefInput" type="text" required autocomplete="off" placeholder="Paste TxHash or Transaction ID here..." />
   <button type="submit" id="ebookInternationalSubmitBtn">Submit for Admin Approval →</button>
  </form>
  <p class="ebook-international-status" id="ebookInternationalStatus" role="status">Select an option, scan the QR or copy the address, then submit your Reference ID for admin approval.</p>
 </section>`;

  function updateQrBox(modal) {
    const opt = getOption(selectedKey);
    const img = modal.querySelector("#ebookInternationalQrImg");
    const title = modal.querySelector("#ebookInternationalSelected");
    const net = modal.querySelector("#ebookInternationalNetwork");
    const addr = modal.querySelector("#ebookInternationalAddress");
    if (img) {
      img.onerror = function () {
        this.onerror = null;
        this.src = getFallbackQrUrl(opt.address);
      };
      img.src = opt.qrImage;
      img.alt = `${opt.label} QR Code`;
    }
    if (title) title.textContent = opt.label;
    if (net) net.textContent = `Network: ${opt.network}`;
    if (addr) addr.textContent = opt.address;
    modal.querySelectorAll("[data-intl-option]").forEach((item) => {
      const active = item.dataset.intlOption === opt.key;
      item.classList.toggle("is-selected", active);
      item.setAttribute("aria-pressed", String(active));
    });
  }

  function updateEstimate(modal, book) {
    const base = Math.max(0, Number(book?.price) || 0);
    const fee = Number((base * 0.1).toFixed(2));
    const a = modal.querySelector("#ebookInternationalBase");
    const b = modal.querySelector("#ebookInternationalAdjustment");
    const c = modal.querySelector("#ebookInternationalEstimate");
    if (a) a.textContent = "₹" + base.toFixed(2);
    if (b) b.textContent = "₹" + fee.toFixed(2);
    if (c) c.textContent = "₹" + (base + fee).toFixed(2);
  }

  function mount(modal, getBook) {
    if (!modal) return;

    // 1. पुराने 'Coming Soon' वाले किसी भी कंटेनर को हटाकर नया पैनल इंजेक्ट करें
    const oldPlaceholders = modal.querySelectorAll(
      ".ebook-international-coming-soon, [data-intl-placeholder], #intlComingSoonBox"
    );
    oldPlaceholders.forEach((el) => el.remove());

    if (!modal.querySelector("#ebookInternationalPanel")) {
      const regionSwitcher = modal.querySelector("[data-checkout-region]")?.parentElement;
      if (regionSwitcher) {
        regionSwitcher.insertAdjacentHTML("afterend", markup);
      } else {
        modal.insertAdjacentHTML("beforeend", markup);
      }
    }

    if (!document.getElementById("ebookIntlQrStyles")) {
      const style = document.createElement("style");
      style.id = "ebookIntlQrStyles";
      style.textContent = `
        .ebook-international-options{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:12px 0 14px}
        .ebook-international-option{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-height:68px;padding:10px 6px;border:1px solid rgba(148,163,184,.28);border-radius:14px;background:rgba(255,255,255,.04);color:#e2e8f0;text-align:center;cursor:pointer;transition:all .2s}
        .ebook-international-option.is-selected{border-color:#6366f1;background:rgba(99,102,241,.22);color:#ffffff;box-shadow:0 4px 12px rgba(99,102,241,.25)}
        .ebook-international-option strong{font-size:12px;font-weight:700}
        .ebook-international-option small{font-size:10px;opacity:.8}
        .ebook-international-preview{display:flex;flex-direction:column;align-items:center;text-align:center;gap:12px;padding:16px;border:1px solid rgba(148,163,184,.22);border-radius:16px;background:rgba(15,23,42,.55);margin-bottom:14px}
        .ebook-international-qr-img{width:170px;height:170px;object-fit:contain;border-radius:12px;background:#ffffff;padding:8px;box-shadow:0 4px 14px rgba(0,0,0,.3)}
        .ebook-international-preview-details{display:flex;width:100%;flex-direction:column;align-items:center;gap:6px}
        .ebook-international-address-row{display:flex;width:100%;align-items:center;justify-content:space-between;gap:8px;background:#0f172a;padding:9px 12px;border-radius:10px;border:1px solid rgba(148,163,184,.2);margin-top:4px}
        .ebook-international-address-row code{word-break:break-all;font-size:11px;color:#f8fafc;text-align:left}
        .ebook-international-address-row button{background:#6366f1;color:#fff;border:none;padding:7px 12px;border-radius:8px;font-size:11px;font-weight:600;white-space:nowrap;cursor:pointer}
        .ebook-international-breakdown,.ebook-international-estimate{display:flex;flex-direction:column;gap:6px;padding:10px 14px;border-radius:12px;background:rgba(255,255,255,.04);margin-bottom:10px;color:#e2e8f0;font-size:13px}
        .ebook-international-breakdown div,.ebook-international-estimate{display:flex;flex-direction:row;justify-content:space-between;align-items:center}
        .ebook-international-estimate strong{color:#ffffff;font-size:16px}
        .ebook-international-ref-form{display:flex;flex-direction:column;gap:8px;margin-top:12px}
        .ebook-international-ref-form label{font-size:12px;color:#cbd5e1;font-weight:600}