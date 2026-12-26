/* International QR checkout & manual admin approval (India Razorpay untouched). */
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
  let customStore = null; // Optional backend/Firestore/Supabase adapter

  const esc = (s) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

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
    } catch {
      // Ignore storage quota errors
    }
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

  const markup = `
    <section class="ebook-international-panel" id="ebookInternationalPanel" hidden aria-label="International QR payment">
      <div class="ebook-international-options" role="group" aria-label="International payment options">
        ${OPTIONS.map(
          (opt, idx) => `
            <button
              type="button"
              class="ebook-international-option ${idx === 0 ? "is-selected" : ""}"
              data-intl-option="${opt.key}"
              aria-pressed="${idx === 0 ? "true" : "false"}"
            >
              <strong>${esc(opt.label)}</strong>
              <small>${esc(opt.network)}</small>
            </button>
          `
        ).join("")}
      </div>

      <div class="ebook-international-preview" aria-live="polite">
        <img
          id="ebookInternationalQrImg"
          src="${esc(OPTIONS[0].qrImage)}"
          alt="${esc(OPTIONS[0].label)} QR Code"
          class="ebook-international-qr-img"
        />
        <div class="ebook-international-preview-details">
          <strong id="ebookInternationalSelected">${esc(OPTIONS[0].label)}</strong>
          <span id="ebookInternationalNetwork">Network: ${esc(OPTIONS[0].network)}</span>
          <div class="ebook-international-address-box">
            <code id="ebookInternationalAddress">${esc(OPTIONS[0].address)}</code>
            <button type="button" id="ebookInternationalCopyBtn">Copy Address</button>
          </div>
        </div>
      </div>

      <div class="ebook-international-breakdown">
        <div><span>Book price</span><strong id="ebookInternationalBase">—</strong></div>
        <div><span>10% estimated fee</span><strong id="ebookInternationalAdjustment">—</strong></div>
      </div>
      <div class="ebook-international-estimate">
        <span>Estimated payable · INR equivalent</span>
        <strong id="ebookInternationalEstimate">—</strong>
      </div>

      <form id="ebookInternationalRefForm" class="ebook-international-ref-form">
        <label for="ebookInternationalRefInput">Enter Payment Transaction / Reference ID *</label>
        <input
          id="ebookInternationalRefInput"
          type="text"
          required
          autocomplete="off"
          placeholder="Paste TxHash or Reference ID"
        />
        <button type="submit" id="ebookInternationalSubmitBtn">Submit for Admin Approval</button>
      </form>

      <p class="ebook-international-status" id="ebookInternationalStatus" role="status">
        Select an option, scan the QR or copy the address, then submit your Reference ID for admin approval.
      </p>
    </section>
  `;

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

    modal.querySelectorAll("[data-intl-option]").forEach((btn) => {
      const active = btn.dataset.intlOption === opt.key;
      btn.classList.toggle("is-selected", active);
      btn.setAttribute("aria-pressed", String(active));
    });
  }

  function updateEstimate(modal, book) {
    const base = Math.max(0, Number(book && book.price) || 0);
    const fee = base * 0.1;
    const total = base + fee;
    const set = (selector, value) => {
      const el = modal.querySelector(selector);
      if (el) el.textContent = value;
    };
    set("#ebookInternationalBase", "₹" + base.toFixed(2));
    set("#ebookInternationalAdjustment", "₹" + fee.toFixed(2));
    set("#ebookInternationalEstimate", "₹" + total.toFixed(2));
  }

  function mount(modal, getBook) {
    const tabs = [...modal.querySelectorAll("[data-checkout-region]")];
    const panel = modal.querySelector("#ebookInternationalPanel");
    const methods = modal.querySelector(".ebook-pay-methods");
    const trust = modal.querySelector(".ebook-pay-trust");
    const pay = modal.querySelector("#razorpayBookPay");

    const setRegion = (value) => {
      region = value === "INTERNATIONAL" ? "INTERNATIONAL" : "INDIA";
      tabs.forEach((tab) => {
        const active = tab.dataset.checkoutRegion === region;
        tab.classList.toggle("is-active", active);
        tab.setAttribute("aria-pressed", String(active));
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
        updateEstimate(modal, getBook ? getBook() : null);
      }

      const feedback = modal.querySelector("#paymentFeedback");
      if (feedback) {
        feedback.textContent = intl
          ? "International QR selected. Book unlocks only after admin approval."
          : "";
      }
    };

    tabs.forEach((tab) =>
      tab.addEventListener("click", () => setRegion(tab.dataset.checkoutRegion))
    );

    modal.querySelectorAll("[data-intl-option]").forEach((btn) =>
      btn.addEventListener("click", () => {
        selectedKey = btn.dataset.intlOption;
        updateQrBox(modal);
      })
    );

    const copyBtn = modal.querySelector("#ebookInternationalCopyBtn");
    const statusEl = modal.querySelector("#ebookInternationalStatus");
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

        const book = (getBook && getBook()) || {};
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
            "Submitted with status pending_admin_approval. Waiting for admin review before unlocking.";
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
      item.id === requestId ? { ...item, status, updatedAt: new Date().toISOString() } : item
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
