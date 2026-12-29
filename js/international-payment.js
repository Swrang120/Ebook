/* EBOOK LEARN — International checkout with currency conversion,
 * reference pattern detection hint, and Supabase submission.
 * India Razorpay remains separate.
 */
(function () {
  "use strict";

  let region = "INDIA";
  let selectedCurrencyIndex = 0;

  // ज़रूरत के हिसाब से रेट अपडेट करें (INR -> USD / EUR)
  const FX_RATES = {
    USD_PER_INR: 1 / 85,
    EUR_PER_INR: 1 / 92,
  };

  const imageOptions = [
    {
      code: "USD",
      symbol: "$",
      locale: "en-US",
      label: "$ US",
      src: "./New%20Project%201%20%5B79BC62B%5D.png",
      alt: "US dollar payment option",
    },
    {
      code: "EUR",
      symbol: "€",
      locale: "de-DE",
      label: "€ EUR",
      src: "./New%20Project%201%20%5B490F812%5D.png",
      alt: "Euro payment option",
    },
  ];

  // A reference string can suggest a network/format, but cannot prove which wallet or exchange sent it.
  function detectReferenceFormat(refId) {
    const v = String(refId || "").trim();
    if (!v) return { label: "Enter a reference to check its format.", valid: false };
    if (/^0x[0-9a-f]{64}$/i.test(v)) return { label: "EVM-style transaction hash detected (network/wallet not verified).", valid: true };
    if (/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(v)) return { label: "TRON-style transaction hash detected (network/provider not verified).", valid: true };
    if (/^[0-9]{18,20}$/.test(v)) return { label: "Numeric payment reference detected (provider not verified).", valid: true };
    if (/^[A-Z0-9][A-Z0-9._:/-]{5,119}$/i.test(v)) return { label: "Reference format looks valid; select the payment channel manually.", valid: true };
    return { label: "Reference format is not recognized. Check the ID and choose the payment channel manually.", valid: false };
  }

  function styles() {
    if (document.getElementById("ebookIntlDemoStyles")) return;
    const style = document.createElement("style");
    style.id = "ebookIntlDemoStyles";
    style.textContent = `
      .ebook-pay-footer[hidden]{display:none!important}
      .ebook-pay-accepted{margin:8px 0 2px;padding:11px 13px;border:1px solid rgba(148,163,184,.2);border-radius:12px;background:rgba(255,255,255,.045);color:#cbd5e1;font-size:12px;line-height:1.55}
      .ebook-pay-accepted b{color:#f8fafc;margin-right:4px}
      .ebook-intl-upload{display:grid;gap:8px;margin-top:4px}
      .ebook-intl-upload label{font-size:13px;font-weight:700;color:#e2e8f0}
      .ebook-intl-upload input{box-sizing:border-box;width:100%;min-height:46px;padding:10px;border:1px dashed rgba(148,163,184,.48);border-radius:12px;background:rgba(255,255,255,.045);color:#e2e8f0;font:12px system-ui,sans-serif}
      .ebook-intl-upload small{color:#aebbd1;font-size:11px;line-height:1.45}
      .ebook-intl-upload-name{color:#86efac!important;overflow-wrap:anywhere}
      #ebookInternationalPanel.ebook-international-panel{display:grid;gap:15px;margin:16px 0 4px;padding:16px;border:1px solid rgba(148,163,184,.22);border-radius:20px;background:linear-gradient(145deg,rgba(30,41,70,.78),rgba(15,23,42,.92));color:#f8fafc}
      #ebookInternationalPanel[hidden]{display:none!important}
      .ebook-intl-options{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}
      .ebook-intl-option{min-height:44px;border:1px solid rgba(148,163,184,.3);border-radius:12px;background:rgba(255,255,255,.06);color:#dbeafe;font:700 13px system-ui,sans-serif;cursor:pointer}
      .ebook-intl-option.is-active{border-color:#8b9cff;background:linear-gradient(120deg,rgba(99,102,241,.35),rgba(59,130,246,.22));color:#fff;box-shadow:0 0 0 1px rgba(129,140,248,.16) inset}
      .ebook-intl-image-frame{display:flex;align-items:center;justify-content:center;min-height:170px;max-height:360px;overflow:hidden;border:1px solid rgba(148,163,184,.25);border-radius:15px;background:#0b1224}
      .ebook-intl-image{display:block;width:100%;max-height:360px;object-fit:contain}
      .ebook-intl-image[hidden]{display:none}
      .ebook-intl-estimate{display:grid;grid-template-columns:1fr auto;gap:9px 14px;padding:13px;border:1px solid rgba(148,163,184,.2);border-radius:14px;background:rgba(255,255,255,.045);font-size:13px}
      .ebook-intl-estimate span{color:#cbd5e1}.ebook-intl-estimate strong{color:#fff;text-align:right;font-variant-numeric:tabular-nums}
      .ebook-intl-estimate .total-label,.ebook-intl-estimate .total-value{padding-top:9px;border-top:1px solid rgba(148,163,184,.2);font-size:15px;font-weight:800}
      .ebook-intl-reference{display:grid;gap:7px}
      .ebook-intl-reference label{font-size:13px;font-weight:700;color:#e2e8f0}
      .ebook-intl-reference input{box-sizing:border-box;width:100%;min-height:46px;padding:11px 13px;border:1px solid rgba(148,163,184,.35);border-radius:12px;background:#0b1224;color:#fff;font:inherit}
      .ebook-intl-reference input:focus,.ebook-intl-reference select:focus{outline:2px solid #818cf8;outline-offset:2px}
      .ebook-intl-reference #ebookIntlFormatHint{display:block;color:#aebbd1;font-size:11px;line-height:1.45}
      #manualPaymentModal .ebook-pay-footer[hidden],#manualPaymentModal .ebook-pay-footer[style*="display: none"]{display:none!important}
      .ebook-intl-reference select{box-sizing:border-box;width:100%;min-height:46px;padding:11px 13px;border:1px solid rgba(148,163,184,.35);border-radius:12px;background:#0b1224;color:#fff;font:inherit}
      .ebook-intl-submit{width:100%;min-height:49px;padding:12px 16px;border:1px solid rgba(196,181,253,.55);border-radius:14px;background:linear-gradient(110deg,#7865f5,#3978e8);color:#fff;font:800 14px system-ui,sans-serif;letter-spacing:.1px;box-shadow:0 8px 25px rgba(91,92,220,.32),inset 0 1px rgba(255,255,255,.22);cursor:pointer}
      .ebook-intl-submit:disabled{opacity:.6;cursor:not-allowed}
      .ebook-intl-demo-note{margin:0;color:#cbd5e1;font-size:12px;line-height:1.5}
      @media(max-width:420px){#ebookInternationalPanel.ebook-international-panel{padding:12px}.ebook-intl-options{gap:6px}.ebook-intl-option{font-size:12px}}
    `;
    document.head.appendChild(style);
  }

  function panelMarkup() {
    return `
      <section id="ebookInternationalPanel" class="ebook-international-panel" hidden aria-label="International payment reference display">
        <div class="ebook-intl-options" role="group" aria-label="Choose currency image">
          ${imageOptions.map((option, index) => '<button type="button" class="ebook-intl-option' + (index === 0 ? ' is-active' : '') + '" data-intl-image-index="' + index + '" aria-pressed="' + (index === 0 ? 'true' : 'false') + '">' + option.label + '</button>').join("")}
        </div>
        <div class="ebook-intl-image-frame">
          ${imageOptions.map((option, index) => '<img class="ebook-intl-image" data-intl-image-index="' + index + '" src="' + option.src + '" alt="' + option.alt + '"' + (index === 0 ? "" : " hidden") + ' loading="eager" decoding="async">').join("")}
        </div>
        <div class="ebook-intl-estimate" aria-live="polite">
          <span>Book price</span><strong id="ebookIntlBookPrice">—</strong>
          <span>10% processing fee</span><strong id="ebookIntlFee">—</strong>
          <span class="total-label">Estimated total</span><strong class="total-value" id="ebookIntlTotal">—</strong>
        </div>
        <div class="ebook-intl-reference">
          <label for="ebookIntlMethod">Payment platform / channel (required)</label>
          <input id="ebookIntlMethod" type="text" list="ebookIntlMethodOptions" required maxlength="80" autocomplete="off" placeholder="Type to search payment channel">
          <datalist id="ebookIntlMethodOptions">
            <option value="International bank transfer"></option>
            <option value="International card payment"></option>
            <option value="Digital wallet / payment provider"></option>
            <option value="Other verified payment channel"></option>
          </datalist>
          <label for="ebookIntlReference">Transaction / Reference ID (required)</label>
          <input id="ebookIntlReference" type="text" maxlength="120" autocomplete="off" spellcheck="false" required placeholder="Enter Transaction / Reference ID">
          <small id="ebookIntlFormatHint" aria-live="polite">The reference format will be checked; the provider cannot be identified from the ID alone.</small>
        </div>
        <div class="ebook-intl-upload">
          <label for="ebookIntlReceipt">Payment screenshot (required)</label>
          <input id="ebookIntlReceipt" type="file" accept="image/jpeg,image/png,image/webp" required>
          <small>Upload a clear payment receipt · JPG, PNG or WebP · Maximum 5 MB.</small>
          <small class="ebook-intl-upload-name" id="ebookIntlReceiptName" aria-live="polite"></small>
        </div>
        <button type="button" class="ebook-intl-submit" id="ebookIntlSubmitReference">Submit Reference ID for Approval →</button>
        <p class="ebook-intl-demo-note" id="ebookIntlDemoStatus" role="status" aria-live="polite">Enter your Transaction / Reference ID for admin approval.</p>
      </section>
    `;
  }

  function convertFromInr(inrAmount, opt) {
    if (!Number.isFinite(inrAmount) || inrAmount < 0) return NaN;
    if (opt.code === "EUR") return inrAmount * FX_RATES.EUR_PER_INR;
    return inrAmount * FX_RATES.USD_PER_INR;
  }

  function formatMoney(amount, opt) {
    if (!Number.isFinite(amount) || amount < 0) return "—";
    return opt.symbol + amount.toLocaleString(opt.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function updateEstimate(modal, book) {
    if (!modal) return;
    const opt = imageOptions[selectedCurrencyIndex] || imageOptions[0];
    const priceInr = Number(book && book.price);
    const convertedPrice = convertFromInr(priceInr, opt);
    const fee = Number.isFinite(convertedPrice) ? Number((convertedPrice * 0.1).toFixed(2)) : NaN;
    const total = Number.isFinite(convertedPrice) && Number.isFinite(fee) ? Number((convertedPrice + fee).toFixed(2)) : NaN;

    const bookNode = modal.querySelector("#ebookIntlBookPrice");
    const feeNode = modal.querySelector("#ebookIntlFee");
    const totalNode = modal.querySelector("#ebookIntlTotal");
    if (bookNode) bookNode.textContent = formatMoney(convertedPrice, opt);
    if (feeNode) feeNode.textContent = formatMoney(fee, opt);
    if (totalNode) totalNode.textContent = formatMoney(total, opt);
  }

  function mount(modal, getBook) {
    if (!modal) return;
    styles();
    const panel = modal.querySelector("#ebookInternationalPanel");
    const tabs = modal.querySelectorAll("[data-checkout-region]");
    const indiaMethods = modal.querySelector(".ebook-pay-methods");
    const trust = modal.querySelector(".ebook-pay-trust");
    const razorpayButton = modal.querySelector("#razorpayBookPay");
    const getCurrentBook = () => (typeof getBook === "function" ? getBook() : null);

    function selectImage(index) {
      const safeIndex = imageOptions[index] ? index : 0;
      selectedCurrencyIndex = safeIndex;
      if (!panel) return;
      panel.querySelectorAll(".ebook-intl-image[data-intl-image-index]").forEach((image) => {
        const active = Number(image.dataset.intlImageIndex) === safeIndex;
        image.hidden = !active;
        image.setAttribute("aria-hidden", String(!active));
      });
      panel.querySelectorAll(".ebook-intl-option[data-intl-image-index]").forEach((button) => {
        const active = Number(button.dataset.intlImageIndex) === safeIndex;
        button.classList.toggle("is-active", active);
        button.setAttribute("aria-pressed", String(active));
      });
      updateEstimate(modal, getCurrentBook());
    }

    function selectRegion(value) {
      region = value === "INTERNATIONAL" ? "INTERNATIONAL" : "INDIA";
      const international = region === "INTERNATIONAL";
      tabs.forEach((tab) => {
        const active = tab.dataset.checkoutRegion === region;
        tab.classList.toggle("is-active", active);
        tab.setAttribute("aria-pressed", String(active));
      });
      if (panel) {
        panel.hidden = !international;
        if (international) updateEstimate(modal, getCurrentBook());
      }
      if (indiaMethods) indiaMethods.hidden = international;
      if (trust) trust.hidden = international;
      const razorpayFooter = modal.querySelector(".ebook-pay-footer");
      if (razorpayFooter) {
        razorpayFooter.hidden = international;
        if (international) razorpayFooter.style.setProperty("display", "none", "important");
        else razorpayFooter.style.removeProperty("display");
      }
      if (razorpayButton) {
        razorpayButton.hidden = international;
        razorpayButton.disabled = international;
        if (international) razorpayButton.style.setProperty("display", "none", "important");
        else razorpayButton.style.removeProperty("display");
      }
    }

    if (panel && panel.dataset.intlBound !== "true") {
      panel.dataset.intlBound = "true";
      panel.addEventListener("click", (event) => {
        const button = event.target.closest("[data-intl-image-index]");
        if (button) selectImage(Number(button.dataset.intlImageIndex));
      });

      const referenceInput = modal.querySelector("#ebookIntlReference");
      const methodSelect = modal.querySelector("#ebookIntlMethod");
      const receiptInput = modal.querySelector("#ebookIntlReceipt");
      const receiptName = modal.querySelector("#ebookIntlReceiptName");
      const statusEl = modal.querySelector("#ebookIntlDemoStatus");
      const formatHint = modal.querySelector("#ebookIntlFormatHint");
      const updateSubmitState = () => {
        if (!submitBtn) return;
        const ref = referenceInput?.value.trim() || "";
        const refCheck = detectReferenceFormat(ref);
        const methodReady = Boolean(methodSelect?.value);
        const file = receiptInput?.files?.[0];
        const fileReady = Boolean(file && /^image\/(jpeg|png|webp)$/.test(file.type) && file.size <= 5 * 1024 * 1024);
        submitBtn.disabled = !(refCheck.valid && methodReady && fileReady);
      };
      receiptInput?.addEventListener("change", () => {
        const file = receiptInput.files?.[0];
        if (file && (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 5 * 1024 * 1024)) {
          receiptInput.value = "";
          if (receiptName) receiptName.textContent = "Choose a JPG, PNG or WebP image up to 5 MB.";
          updateSubmitState();
          return;
        }
        if (receiptName) receiptName.textContent = file ? "Selected: " + file.name : "";
        updateSubmitState();
      });
      methodSelect?.addEventListener("change", updateSubmitState);
      const submitBtn =
        modal.querySelector("#ebookIntlSubmitReference") ||
        modal.querySelector("#ebookIntlSubmitBtn") ||
        modal.querySelector("button[type='submit'], .ebook-intl-submit");

      if (referenceInput && statusEl) {
        referenceInput.addEventListener("input", () => {
          const result = detectReferenceFormat(referenceInput.value);
          if (formatHint) formatHint.textContent = result.label;
          statusEl.style.color = result.valid ? "#cbd5e1" : "#fbbf24";
          statusEl.textContent = result.valid
            ? "Reference format checked. Select the payment channel and upload the receipt."
            : "Please check the Transaction / Reference ID format.";
          updateSubmitState();
        });
      }
      updateSubmitState();

      if (submitBtn && referenceInput && statusEl) {
        let isSubmitting = false;

        submitBtn.addEventListener("click", async (e) => {
          e.preventDefault();
          if (isSubmitting) return;

          const refVal = referenceInput.value.trim().replace(/\s+/g, "");
          const receiptFile = receiptInput?.files?.[0];
          const refCheck = detectReferenceFormat(refVal);
          if (!refCheck.valid) {
            statusEl.style.color = "#f87171";
            statusEl.textContent = "Please enter a valid Transaction / Reference ID.";
            return;
          }
          if (!receiptFile || !/^image\/(jpeg|png|webp)$/.test(receiptFile.type) || receiptFile.size > 5 * 1024 * 1024) {
            statusEl.style.color = "#f87171";
            statusEl.textContent = "Please upload a JPG, PNG or WebP payment screenshot up to 5 MB.";
            receiptInput?.focus();
            return;
          }

          const sb = window.EbookAuth?.getClient?.();
          if (!sb) {
            statusEl.style.color = "#f87171";
            statusEl.textContent = "Please log in first to submit your Reference ID.";
            return;
          }

          const { data: authData, error: sessionErr } = await sb.auth.getSession();
          const usr = authData?.session?.user;
          if (sessionErr || !usr) {
            statusEl.style.color = "#f87171";
            statusEl.textContent = "Please log in first to submit your Reference ID.";
            return;
          }

          const book = getCurrentBook();
          if (!book?.id) {
            statusEl.style.color = "#f87171";
            statusEl.textContent = "Book details missing. Please refresh and try again.";
            return;
          }

          const opt = imageOptions[selectedCurrencyIndex] || imageOptions[0];
          const selectedMethod = methodSelect?.value || "";
          if (!selectedMethod) {
            statusEl.style.color = "#f87171";
            statusEl.textContent = "Payment method could not be identified from this reference. Please choose it manually.";
            methodSelect?.focus();
            return;
          }

          isSubmitting = true;
          submitBtn.disabled = true;
          statusEl.style.color = "#cbd5e1";
          statusEl.textContent = "Submitting reference and receipt for manual admin review…";

          try {
            const escapedRef = refVal.replace(/[%_\\]/g, "\\$&");
            const { data: dup, error: dupErr } = await sb
              .from("ebook_payments")
              .select("id")
              .ilike("utr", escapedRef)
              .limit(1);

            if (dupErr) throw dupErr;

            if (dup && dup.length > 0) {
              statusEl.style.color = "#f87171";
              statusEl.textContent = "Error: This Reference ID has already been used.";
              return;
            }

            const priceInr = Number(book?.price) || 0;
            const convertedPrice = convertFromInr(priceInr, opt);
            const processingFee = Number((convertedPrice * 0.1).toFixed(2));
            const totalConverted = Number((convertedPrice + processingFee).toFixed(2));
            if (!Number.isFinite(priceInr) || priceInr <= 0 || !Number.isFinite(totalConverted)) {
              throw new Error("The book price could not be calculated. Please reopen checkout.");
            }

            const ext = receiptFile.type === "image/png" ? "png" : receiptFile.type === "image/webp" ? "webp" : "jpg";
            const receiptPath = usr.id + "/international-" + (window.crypto?.randomUUID?.() || (Date.now() + "-" + Math.random().toString(36).slice(2))) + "." + ext;
            const { error: uploadErr } = await sb.storage.from("ebook-payment-receipts").upload(receiptPath, receiptFile, {
              cacheControl: "3600",
              contentType: receiptFile.type,
              upsert: false,
            });
            if (uploadErr) throw uploadErr;

            const { error: insertErr } = await sb.from("ebook_payments").insert({
              user_id: usr.id,
              book_id: book.id,
              amount: priceInr,
              cash_amount: priceInr,
              token_amount: 0,
              payment_method: "international_qr",
              upi_app: opt.code,
              payer_name: usr.user_metadata?.full_name || usr.email || "International Buyer",
              utr: refVal,
              transaction_at: new Date().toISOString(),
              screenshot_path: receiptPath,
              ocr_text: "",
              status: "pending",
              review_note: "International QR | Currency: " + opt.code + " | Customer total: " + formatMoney(totalConverted, opt) + " (includes 10% processing fee) | User-selected payment method: " + selectedMethod + " | Payment screenshot uploaded | Pending Admin Approval",
            });

            if (insertErr) {
              await sb.storage.from("ebook-payment-receipts").remove([receiptPath]);
              throw insertErr;
            }

            referenceInput.value = "";
            if (methodSelect) methodSelect.value = "";
            if (receiptInput) receiptInput.value = "";
            updateSubmitState();
            if (receiptName) receiptName.textContent = "";
            statusEl.style.color = "#4ade80";
            statusEl.textContent = "✓ Submitted for Admin review. Status: Pending. Your book unlocks only after an admin approves the payment; rejected requests remain locked.";
            if (typeof window.refreshMyPurchases === "function") window.refreshMyPurchases().catch((error) => console.warn("Payment status refresh:", error));
          } catch (err) {
            statusEl.style.color = "#f87171";
            statusEl.textContent = err?.message || "Submission failed. Please try again.";
          } finally {
            isSubmitting = false;
            updateSubmitState();
          }
        });
      }
    }

    tabs.forEach((tab) => {
      if (tab.dataset.intlCompatibilityBound === "true") return;
      tab.dataset.intlCompatibilityBound = "true";
      tab.addEventListener("click", () => selectRegion(tab.dataset.checkoutRegion));
    });

    selectImage(selectedCurrencyIndex);
    selectRegion(region);
  }

  function getRegion() {
    return region;
  }

  window.EbookInternationalPayment = { panelMarkup, mount, updateEstimate, getRegion };
})();
