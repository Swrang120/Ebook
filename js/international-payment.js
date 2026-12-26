/* EBOOK LEARN — International QR checkout & manual admin approval.
 * India Razorpay is handled separately by razorpay-payment.js and is untouched.
 */
(function () {
  "use strict";

  const OPTIONS = [
    {
      key: "usdt_tron",
      label: "USDT (Tron Network)",
      network: "Tron (TRC20)",
      qrImage: "IMG_20261226_094217.jpg",
      address: "TVCJRRc8wevQHngxUhktg2RK5iZGsKY2vX",
    },
    {
      key: "eur_base",
      label: "EUR (Base Network)",
      network: "Base",
      qrImage: "IMG_20261226_094239.jpg",
      address: "0x44Cc3D698d57b31979C31aCd97d6b8719fF8bbcd",
    },
    {
      key: "bnb_chain",
      label: "BNB (BNB Chain)",
      network: "BNB Smart Chain (BEP20)",
      qrImage: "IMG_20261226_094303.jpg",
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
   <img id="ebookInternationalQrImg" src="${esc(first.qrImage)}" alt="${esc(
    first.label
  )} QR Code" class="ebook-international-qr-img" />
   <div class="ebook-international-preview-details">
    <strong id="ebookInternationalSelected">${esc(first.label)}</strong>
    <span id="ebookInternationalNetwork">Network: ${esc(first.network)}</span>
    <div class="ebook-international-address-row">
     <code id="ebookInternationalAddress">${esc(first.address)}</code>
     <button type="button" id="ebookInternationalCopyBtn">Copy Address</button>
    </div>
   </div>
  </div>
  <div class="ebook-international-breakdown"><div><span>Book price</span><strong id="ebookInternationalBase">—</strong></div><div><span>10% estimated fee</span><strong id="ebookInternationalAdjustment">—</strong></div></div>
  <div class="ebook-international-estimate"><span>Estimated payable · INR</span><strong id="ebookInternationalEstimate">—</strong></div>
  <form id="ebookInternationalRefForm" class="ebook-international-ref-form">
   <label for="ebookInternationalRefInput">Enter Payment Transaction / Reference ID *</label>
   <input id="ebookInternationalRefInput" type="text" required autocomplete="off" placeholder="Paste TxHash or Reference ID" />
   <button type="submit" id="ebookInternationalSubmitBtn">Submit for Admin Approval</button>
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
    if (!document.getElementById("ebookIntlQrStyles")) {
      const style = document.createElement("style");
      style.id = "ebookIntlQrStyles";
      style.textContent = `.ebook-international-options{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px;margin:4px 0 14px}.ebook-international-option{display:flex;flex-direction:column;align-items:flex-start;gap:5px;min-height:80px;padding:11px;border:1px solid rgba(148,163,184,.25);border-radius:14px;background:rgba(255,255,255,.04);color:inherit;text-align:left;cursor:pointer}.ebook-international-option.is-selected{border-color:#818cf8;background:rgba(99,102,241,.14)}.ebook-international-option strong{font-size:12px}.ebook-international-option small{font-size:10px;opacity:.75}.ebook-international-preview{display:flex;align-items:center;gap:14px;padding:14px;border:1px solid rgba(148,163,184,.2);border-radius:16px;margin-bottom:14px}.ebook-international-qr-img{width:118px;height:118px;flex:0 0 118px;object-fit:contain;border-radius:12px;background:#fff;padding:6px}.ebook-international-preview-details{display:flex;min-width:0;flex:1;flex-direction:column;gap:7px}.ebook-international-address-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px}.ebook-international-address-row code{word-break:break-all;font-size:11px}.ebook-international-address-row button,.ebook-international-ref-form button{padding:8px 12px;border-radius:9px;cursor:pointer}.ebook-international-ref-form{display:flex;flex-direction:column;gap:8px;margin-top:12px}.ebook-international-ref-form input{padding:10px;border-radius:10px;border:1px solid rgba(148,163,184,.35);background:rgba(255,255,255,.05);color:inherit}.ebook-international-status{font-size:12px;line-height:1.5;margin-top:10px}@media(max-width:460px){.ebook-international-options{grid-template-columns:1fr;gap:6px}.ebook-international-preview{flex-direction:column;align-items:flex-start}.ebook-international-qr-img{width:132px;height:132px}}`;
      document.head.appendChild(style);
    }

    const tabs = [...modal.querySelectorAll("[data-checkout-region]")];
    const panel = modal.querySelector("#ebookInternationalPanel");
    const methods = modal.querySelector(".ebook-pay-methods");
    const trust = modal.querySelector(".ebook-pay-trust");
    const pay = modal.querySelector("#razorpayBookPay");

    const setRegion = (value) => {
      region = value === "INTERNATIONAL" ? "INTERNATIONAL" : "INDIA";
      tabs.forEach((t) => {
        const active = t.dataset.checkoutRegion === region;
        t.classList.toggle("is-active", active);
        t.setAttribute("aria-pressed", String(active));
      });
      const intl = region === "INTERNATIONAL";
      if (panel) panel.hidden = !intl;
      if (methods) methods.hidden = intl;
      if (trust) trust.hidden = intl;
      if (pay) {
        pay.hidden = intl;
        pay.disabled = intl;
      }
      if (intl) {
        updateQrBox(modal);
        updateEstimate(modal, getBook?.());
      }
      const feedback = modal.querySelector("#paymentFeedback");
      if (feedback) {
        feedback.textContent = intl
          ? "International QR checkout. Book unlocks only after admin approval."
          : "";
      }
    };

    tabs.forEach((t) =>
      t.addEventListener("click", () => setRegion(t.dataset.checkoutRegion))
    );
    modal.querySelectorAll("[data-intl-option]").forEach((btn) =>
      btn.addEventListener("click", () => {
        selectedKey = btn.dataset.intlOption;
        updateQrBox(modal);
      })
    );

    const statusEl = modal.querySelector("#ebookInternationalStatus");
    const copyBtn = modal.querySelector("#ebookInternationalCopyBtn");
    if (copyBtn) {
      copyBtn.addEventListener("click", async () => {
        const addr = getOption(selectedKey).address;
        try {
          await navigator.clipboard.writeText(addr);
          if (statusEl) statusEl.textContent = "Receiving address copied.";
        } catch {
          if (statusEl) statusEl.textContent = "Copy failed. Copy the address manually.";
        }
      });
    }

    const form = modal.querySelector("#ebookInternationalRefForm");
    const input = modal.querySelector("#ebookInternationalRefInput");
    if (form && input) {
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const referenceId = input.value.trim();
        if (!referenceId) {
          if (statusEl) statusEl.textContent = "Reference ID is required.";
          return;
        }
        if (await isDuplicateRef(referenceId)) {
          if (statusEl) statusEl.textContent = "Reference ID already used";
          return;
        }

        const book = getBook?.() || {};
        const base = Math.max(0, Number(book.price) || 0);
        const total = Number((base * 1.1).toFixed(2));
        const opt = getOption(selectedKey);

        const record = {
          id: "intl_" + Date.now(),
          bookId: book.id || null,
          bookTitle: book.title || "Untitled Book",
          basePriceInr: base,
          estimatedPayableInr: total,
          optionKey: opt.key,
          optionLabel: opt.label,
          network: opt.network,
          receivingAddress: opt.address,
          qrImage: opt.qrImage,
          referenceId,
          status: "pending_admin_approval",
          createdAt: new Date().toISOString(),
        };

        await saveRequest(record);
        input.value = "";
        if (statusEl) {
          statusEl.textContent =
            "Submitted with status pending_admin_approval. Waiting for admin approval.";
        }
        window.dispatchEvent(
          new CustomEvent("ebook:intl-request-created", { detail: record })
        );
      });
    }

    setRegion("INDIA");
  }

  function setStoreAdapter(adapter) {
    customStore = adapter || null;
  }

  function getPurchaseRequests() {
    return readLocalRequests();
  }

  function setRequestStatus(requestId, status) {
    const list = readLocalRequests().map((item) =>
      item.id === requestId
        ? { ...item, status, updatedAt: new Date().toISOString() }
        : item
    );
    writeLocalRequests(list);
    return list;
  }

  window.EbookInternationalPayment = {
    panelMarkup: () => markup,
    mount,
    updateEstimate,
    getRegion: () => region,
    setStoreAdapter,
    getPurchaseRequests,
    setRequestStatus,
  };
})();
