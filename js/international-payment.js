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

  const PAYMENT_PLATFORMS = [
    { id: "paypal", name: "PayPal", mark: "P", logo: "https://cdn.simpleicons.org/paypal/FFFFFF", min: 17, max: 17 },
    { id: "wise", name: "Wise", mark: "W", logo: "https://cdn.simpleicons.org/wise/FFFFFF", min: 9, max: 16 },
    { id: "payoneer", name: "Payoneer", mark: "pay", logo: "https://cdn.simpleicons.org/payoneer/FFFFFF", min: 10, max: 20 },
    { id: "stripe", name: "International Card / Stripe", mark: "S", logo: "https://cdn.simpleicons.org/stripe/FFFFFF", min: 12, max: 27 },
    { id: "revolut", name: "Revolut", mark: "R", logo: "https://cdn.simpleicons.org/revolut/FFFFFF", min: 8, max: 20 },
    { id: "swift", name: "SWIFT / Bank Wire Transfer", mark: "SWIFT", logo: "", min: 8, max: 35 },
  ];
  let selectedPlatformId = "";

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
      .ebook-intl-platform-search{display:grid;gap:7px}
      .ebook-intl-platform-search label,.ebook-intl-platform-label{font-size:13px;font-weight:750;color:#e2e8f0}
      #ebookIntlPlatformSearch{box-sizing:border-box;width:100%;min-height:46px;padding:11px 14px;border:1px solid rgba(148,163,184,.35);border-radius:13px;background:#0b1224;color:#fff;font:inherit}
      .ebook-intl-platform-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
      .ebook-intl-other-card{border-style:dashed;border-color:#8b83e8;background:linear-gradient(135deg,rgba(82,68,174,.25),rgba(19,29,52,.9))}
      .ebook-intl-use-custom button{width:100%;padding:10px 12px;border:1px solid #8b83e8;border-radius:12px;background:#29245a;color:#fff;text-align:left;font:inherit;cursor:pointer}
      .ebook-intl-custom-platform{display:grid;gap:7px;padding:12px;border:1px solid rgba(139,131,232,.55);border-radius:13px;background:rgba(35,34,75,.35)}
      .ebook-intl-custom-platform label{font-size:13px;font-weight:750;color:#e2e8f0}
      #ebookIntlCustomPlatform{box-sizing:border-box;width:100%;min-height:44px;padding:10px 12px;border:1px solid rgba(148,163,184,.35);border-radius:11px;background:#0b1224;color:#fff;font:inherit}
      .ebook-intl-platform-card{display:flex;align-items:center;gap:10px;min-height:62px;padding:9px 11px;border:1px solid rgba(148,163,184,.25);border-radius:14px;background:linear-gradient(145deg,rgba(40,49,78,.76),rgba(15,23,42,.9));color:#eaf0ff;text-align:left;cursor:pointer}
      .ebook-intl-platform-card[hidden]{display:none!important}
      .ebook-intl-platform-card.is-active{border-color:#9b8cff;background:linear-gradient(130deg,rgba(91,77,210,.42),rgba(35,93,151,.3));box-shadow:0 0 0 1px #9b8cff55 inset,0 5px 18px #4338ca30}
      .ebook-intl-platform-mark{display:grid;place-items:center;flex:0 0 34px;width:34px;height:34px;border:1px solid #ffffff24;border-radius:11px;background:linear-gradient(145deg,#37436d,#191f3b);color:#fff;font-size:14px;font-weight:900;letter-spacing:-.5px}.ebook-intl-platform-mark img{display:block;width:21px;height:21px;object-fit:contain}
      .ebook-intl-platform-card[data-platform="wise"] .ebook-intl-platform-mark{background:linear-gradient(145deg,#9fe870,#397d39);color:#10220c}
      .ebook-intl-platform-card[data-platform="paypal"] .ebook-intl-platform-mark{background:linear-gradient(145deg,#2368a8,#123d76)}
      .ebook-intl-platform-card[data-platform="payoneer"] .ebook-intl-platform-mark{background:linear-gradient(145deg,#f15b50,#9f292c)}
      .ebook-intl-platform-card[data-platform="stripe"] .ebook-intl-platform-mark{background:linear-gradient(145deg,#7864f6,#4935a7)}
      .ebook-intl-platform-card[data-platform="revolut"] .ebook-intl-platform-mark{background:linear-gradient(145deg,#424858,#10131c)}
      .ebook-intl-platform-card[data-platform="swift"] .ebook-intl-platform-mark{font-size:9px;letter-spacing:0}
      .ebook-intl-platform-name{font-size:12px;font-weight:800;line-height:1.25}
      .ebook-intl-platform-check{margin-left:auto;color:#9ef3bd;font-weight:900}
      .ebook-intl-platform-card:not(.is-active) .ebook-intl-platform-check{visibility:hidden}
      .ebook-intl-reference .ebook-intl-counter{display:flex;justify-content:space-between;gap:8px;color:#aebbd1;font-size:11px}
      .ebook-intl-upload .ebook-intl-upload-trigger{display:flex;align-items:center;justify-content:center;gap:10px;min-height:76px;padding:14px;border:1px dashed rgba(167,157,255,.65);border-radius:16px;background:linear-gradient(145deg,rgba(91,75,169,.2),rgba(12,20,40,.8));color:#f2efff;text-align:center;font-size:13px;font-weight:800;cursor:pointer}
      .ebook-intl-upload .ebook-intl-upload-trigger span{display:block;color:#aebbd1;font-size:11px;font-weight:500}
      .ebook-intl-upload{position:relative!important;isolation:isolate}.ebook-intl-upload .ebook-intl-upload-trigger{position:relative!important;z-index:1;pointer-events:none;min-height:82px}.ebook-intl-upload input[type=file]{position:absolute!important;inset:0!important;z-index:3!important;display:block!important;width:100%!important;height:100%!important;min-height:82px!important;padding:0!important;margin:0!important;overflow:hidden!important;clip:auto!important;clip-path:none!important;opacity:0!important;cursor:pointer!important;border:0!important;background:transparent!important;font-size:0!important}
      .ebook-intl-upload input[type=file]:focus-visible+.ebook-intl-upload-trigger{outline:2px solid #a99aff;outline-offset:3px}
      .ebook-pay-footer[hidden],#manualPaymentModal .ebook-pay-footer[hidden]{display:none!important;visibility:hidden!important;pointer-events:none!important}
      .ebook-intl-receipt-preview{display:block;width:auto;max-width:100%;max-height:180px;margin:8px auto 0;border:1px solid rgba(167,157,255,.42);border-radius:12px;object-fit:contain;box-shadow:0 8px 24px rgba(0,0,0,.22)}
      .ebook-intl-receipt-preview[hidden]{display:none!important}
      @media(max-width:420px){#ebookInternationalPanel.ebook-international-panel{padding:12px}.ebook-intl-options{gap:6px}.ebook-intl-option{font-size:12px}.ebook-intl-platform-grid{gap:7px}.ebook-intl-platform-card{padding:8px;gap:7px}.ebook-intl-platform-name{font-size:11px}.ebook-intl-platform-mark{flex-basis:30px;width:30px;height:30px}}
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
        <div class="ebook-intl-platform-search">
          <label for="ebookIntlPlatformSearch">Choose payment platform</label>
          <input id="ebookIntlPlatformSearch" type="search" autocomplete="off" placeholder="Search PayPal, Wise, Payoneer, Stripe…">
          <div class="ebook-intl-platform-grid" id="ebookIntlPlatformGrid" role="group" aria-label="Global fiat payment platforms">
            ${PAYMENT_PLATFORMS.map((platform) => '<button type="button" class="ebook-intl-platform-card" data-platform="' + platform.id + '" aria-pressed="false"><span class="ebook-intl-platform-mark" aria-hidden="true">' + (platform.logo ? '<img src="' + platform.logo + '" alt="" loading="lazy">' : platform.mark) + '</span><span class="ebook-intl-platform-name">' + platform.name + '</span><span class="ebook-intl-platform-check" aria-hidden="true">✓</span></button>').join("")}
            <button type="button" class="ebook-intl-platform-card ebook-intl-other-card" data-platform="other" aria-pressed="false"><span class="ebook-intl-platform-mark" aria-hidden="true">＋</span><span class="ebook-intl-platform-name">Other Platform</span><span class="ebook-intl-platform-check" aria-hidden="true">✓</span></button>
          </div>
          <div id="ebookIntlUseCustomWrap" class="ebook-intl-use-custom" hidden></div>
          <div id="ebookIntlCustomPlatformWrap" class="ebook-intl-custom-platform" hidden>
            <label for="ebookIntlCustomPlatform">Enter Platform / App Name (Required)</label>
            <input id="ebookIntlCustomPlatform" type="text" maxlength="60" autocomplete="off" placeholder="Type the exact name of the payment app or bank used...">
          </div>
          <small id="ebookIntlPlatformSelected" class="ebook-intl-demo-note" aria-live="polite">Tap a platform card to select it.</small>
        </div>
        <div class="ebook-intl-reference">
          <label for="ebookIntlReference">Transaction / Reference ID (required)</label>
          <input id="ebookIntlReference" type="text" maxlength="35" minlength="8" inputmode="text" autocomplete="off" spellcheck="false" autocapitalize="off" required disabled placeholder="Select a platform first">
          <div class="ebook-intl-counter"><small id="ebookIntlFormatHint" aria-live="polite">Select a platform to see its ID requirements.</small><small id="ebookIntlCharCount">0 / — chars</small></div>
        </div>
        <div class="ebook-intl-upload">
          <label for="ebookIntlReceipt">Payment screenshot (required)</label>
          <input id="ebookIntlReceipt" type="file" accept="image/*" aria-label="Choose payment screenshot from gallery" required>
          <label class="ebook-intl-upload-trigger" for="ebookIntlReceipt"><span aria-hidden="true">⇧</span><span>Tap to Upload Payment Receipt<span>JPG, PNG, WebP · Maximum 5 MB</span></span></label>
          <small class="ebook-intl-upload-name" id="ebookIntlReceiptName" aria-live="polite">No receipt selected.</small>
          <img id="ebookIntlReceiptPreview" class="ebook-intl-receipt-preview" alt="Selected payment screenshot preview" hidden>
        </div>
        <button type="button" class="ebook-intl-submit" id="ebookIntlSubmitReference">Submit Payment for Admin Review →</button>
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
        razorpayFooter.setAttribute("aria-hidden", String(international));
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
      const platformSearch = modal.querySelector("#ebookIntlPlatformSearch");
      const platformGrid = modal.querySelector("#ebookIntlPlatformGrid");
      const platformSelected = modal.querySelector("#ebookIntlPlatformSelected");
      const customPlatformWrap = modal.querySelector("#ebookIntlCustomPlatformWrap");
      const customPlatformInput = modal.querySelector("#ebookIntlCustomPlatform");
      const useCustomWrap = modal.querySelector("#ebookIntlUseCustomWrap");
      const charCount = modal.querySelector("#ebookIntlCharCount");
      const receiptInput = modal.querySelector("#ebookIntlReceipt");
      const receiptName = modal.querySelector("#ebookIntlReceiptName");
      const statusEl = modal.querySelector("#ebookIntlDemoStatus");
      const formatHint = modal.querySelector("#ebookIntlFormatHint");
      const submitBtn =
        modal.querySelector("#ebookIntlSubmitReference") ||
        modal.querySelector("#ebookIntlSubmitBtn") ||
        modal.querySelector("button[type='submit'], .ebook-intl-submit");

      const getSelectedPlatform = () => selectedPlatformId === "other"
        ? { id: "other", name: String(customPlatformInput?.value || "").trim(), min: 6, max: 40 }
        : PAYMENT_PLATFORMS.find((item) => item.id === selectedPlatformId) || null;
      const validatePlatformReference = (value) => {
        const platform = getSelectedPlatform();
        const ref = String(value || "").trim();
        if (!platform || !/^[A-Za-z0-9]+$/.test(ref)) return false;
        return ref.length >= platform.min && ref.length <= platform.max;
      };
      const updatePlatformCards = () => {
        platformGrid?.querySelectorAll("[data-platform]").forEach((card) => {
          const active = card.dataset.platform === selectedPlatformId;
          card.classList.toggle("is-active", active);
          card.setAttribute("aria-pressed", String(active));
        });
      };
      const updateSubmitState = () => {
        if (!submitBtn) return;
        const refReady = validatePlatformReference(referenceInput?.value);
        const selected = getSelectedPlatform();
        const platformReady = Boolean(selected && selected.name && (selectedPlatformId !== "other" || selected.name.length <= 60));
        const file = receiptInput?.files?.[0];
        const fileReady = Boolean(file && /^image\/(jpeg|png|webp)$/.test(file.type) && file.size <= 5 * 1024 * 1024);
        submitBtn.disabled = !(refReady && platformReady && fileReady);
      };
      const selectPlatform = (platformId, customName) => {
        const platform = platformId === "other"
          ? { id: "other", name: String(customName || customPlatformInput?.value || "").trim(), min: 6, max: 40 }
          : PAYMENT_PLATFORMS.find((item) => item.id === platformId);
        if (!platform) return;
        selectedPlatformId = platform.id;
        if (customPlatformWrap) customPlatformWrap.hidden = platformId !== "other";
        if (platformId === "other" && customPlatformInput && customName) customPlatformInput.value = customName;
        if (referenceInput) {
          referenceInput.disabled = false;
          referenceInput.value = "";
          referenceInput.minLength = platform.min;
          referenceInput.maxLength = platform.max;
          referenceInput.placeholder = platform.min === platform.max
            ? "Enter exactly " + platform.min + " letters / numbers"
            : "Enter " + platform.min + "–" + platform.max + " letters / numbers";
        }
        if (formatHint) formatHint.textContent = platformId === "other"
          ? "Custom platform: enter 6–40 alphanumeric characters."
          : platform.min === platform.max
            ? platform.name + ": exactly " + platform.min + " alphanumeric characters."
            : platform.name + ": " + platform.min + "–" + platform.max + " alphanumeric characters.";
        if (charCount) charCount.textContent = "0 / " + platform.max + " chars";
        if (platformSelected) platformSelected.textContent = platformId === "other" && !platform.name
          ? "Other Platform selected — enter the app or bank name below."
          : "Selected: " + platform.name;
        updatePlatformCards();
        updateSubmitState();
      };
      platformGrid?.addEventListener("click", (event) => {
        const card = event.target.closest("[data-platform]");
        if (card) selectPlatform(card.dataset.platform);
      });
      platformSearch?.addEventListener("input", () => {
        const rawQuery = platformSearch.value.trim();
        const query = rawQuery.toLowerCase();
        let exactMatch = false;
        platformGrid?.querySelectorAll("[data-platform]").forEach((card) => {
          if (card.dataset.platform === "other") return;
          const matches = card.textContent.toLowerCase().includes(query);
          card.hidden = Boolean(query) && !matches;
          if (card.textContent.trim().toLowerCase() === query) exactMatch = true;
        });
        const otherCard = platformGrid?.querySelector('[data-platform="other"]');
        if (otherCard) otherCard.hidden = Boolean(query) && !("other platform".includes(query));
        if (useCustomWrap) {
          useCustomWrap.replaceChildren();
          useCustomWrap.hidden = !rawQuery || exactMatch || PAYMENT_PLATFORMS.some((p) => p.name.toLowerCase() === query);
          if (!useCustomWrap.hidden) {
            const useButton = document.createElement("button");
            useButton.type = "button";
            useButton.textContent = 'Use "' + rawQuery + '" as a custom platform';
            useButton.addEventListener("click", () => {
              if (customPlatformInput) customPlatformInput.value = rawQuery.slice(0, 60);
              selectPlatform("other", rawQuery.slice(0, 60));
              useCustomWrap.hidden = true;
            });
            useCustomWrap.appendChild(useButton);
          }
        }
      });
      customPlatformInput?.addEventListener("input", () => {
        if (selectedPlatformId === "other") {
          const platform = getSelectedPlatform();
          if (platformSelected) platformSelected.textContent = platform.name
            ? "Selected custom platform: " + platform.name
            : "Other Platform selected — enter the app or bank name below.";
          updateSubmitState();
        }
      });
      referenceInput?.addEventListener("input", () => {
        const platform = getSelectedPlatform();
        const value = referenceInput.value;
        const valid = validatePlatformReference(value);
        if (charCount) charCount.textContent = value.length + " / " + (platform ? platform.max : "—") + " chars";
        if (formatHint && platform) {
          formatHint.textContent = valid
            ? "✓ " + (platform.name || "Custom platform") + " reference length and alphanumeric format are valid."
            : (platform.name || "Custom platform") + ": " + platform.min + "–" + platform.max + " alphanumeric characters required.";
        }
        updateSubmitState();
      });
      let pickerReturnPending = false;
      receiptInput?.addEventListener("click", () => {
        pickerReturnPending = true;
        modal.dataset.intlPickerWasOpen = modal.classList.contains("open") ? "true" : "false";
      });
      const restoreCheckoutAfterPicker = () => {
        if (!pickerReturnPending) return;
        pickerReturnPending = false;
        if (modal.dataset.intlPickerWasOpen === "true") {
          modal.classList.add("open");
          modal.setAttribute("aria-hidden", "false");
          const card = modal.querySelector(".payment-card");
          if (card) card.style.maxHeight = "calc(100dvh - 16px)";
        }
        delete modal.dataset.intlPickerWasOpen;
      };
      document.addEventListener("visibilitychange", () => { if (!document.hidden) restoreCheckoutAfterPicker(); });
      window.addEventListener("focus", restoreCheckoutAfterPicker);
      receiptInput?.addEventListener("change", () => {
        restoreCheckoutAfterPicker();
        const file = receiptInput.files?.[0];
        if (file && (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 5 * 1024 * 1024)) {
          receiptInput.value = "";
          if (receiptName) receiptName.textContent = "Unsupported file. Choose JPG, PNG or WebP up to 5 MB.";
          updateSubmitState();
          return;
        }
        if (receiptName) receiptName.textContent = file ? "✓ Selected: " + file.name : "No receipt selected.";
        const receiptPreview = modal.querySelector("#ebookIntlReceiptPreview");
        if (receiptPreview) {
          if (receiptPreview.dataset.objectUrl) URL.revokeObjectURL(receiptPreview.dataset.objectUrl);
          if (file) {
            const previewUrl = URL.createObjectURL(file);
            receiptPreview.src = previewUrl;
            receiptPreview.dataset.objectUrl = previewUrl;
            receiptPreview.hidden = false;
          } else {
            receiptPreview.removeAttribute("src");
            delete receiptPreview.dataset.objectUrl;
            receiptPreview.hidden = true;
          }
        }
        updateSubmitState();
      });
      updateSubmitState();

      if (submitBtn && referenceInput && statusEl) {
        let isSubmitting = false;

        submitBtn.addEventListener("click", async (e) => {
          e.preventDefault();
          if (isSubmitting) return;

          const refVal = referenceInput.value.trim();
          const receiptFile = receiptInput?.files?.[0];
          const selectedPlatform = getSelectedPlatform();
          if (!selectedPlatform || (selectedPlatformId === "other" && !selectedPlatform.name) || !validatePlatformReference(refVal)) {
            statusEl.style.color = "#f87171";
            statusEl.textContent = selectedPlatformId === "other" && !selectedPlatform?.name
              ? "Enter the payment app or bank name, then provide a valid 6–40 character reference ID."
              : "Select a payment platform and enter a valid alphanumeric reference with its required length.";
            referenceInput?.focus();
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
          const selectedMethod = selectedPlatform.name;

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
              upi_app: selectedMethod,
              payer_name: usr.user_metadata?.full_name || usr.email || "International Buyer",
              utr: refVal,
              transaction_at: new Date().toISOString(),
              screenshot_path: receiptPath,
              ocr_text: "",
              status: "pending",
              review_note: "International QR | Currency / Option: " + opt.code + " | Customer total: " + formatMoney(totalConverted, opt) + " (includes 10% processing fee) | Platform / App / Bank: " + selectedMethod + " | User-selected payment method: " + selectedMethod + " | Payment screenshot uploaded | Pending Admin Approval",
            });

            if (insertErr) {
              await sb.storage.from("ebook-payment-receipts").remove([receiptPath]);
              throw insertErr;
            }

            referenceInput.value = "";
            selectedPlatformId = "";
            if (customPlatformInput) customPlatformInput.value = "";
            if (customPlatformWrap) customPlatformWrap.hidden = true;
            if (useCustomWrap) { useCustomWrap.hidden = true; useCustomWrap.replaceChildren(); }
            if (referenceInput) {
              referenceInput.disabled = true;
              referenceInput.minLength = 0;
              referenceInput.maxLength = 40;
              referenceInput.minLength = 0;
              referenceInput.placeholder = "Select a platform first";
            }
            if (platformSelected) platformSelected.textContent = "Tap a platform card to select it.";
            if (platformSearch) platformSearch.value = "";
            platformGrid?.querySelectorAll("[data-platform]").forEach((card) => { card.hidden = false; });
            if (charCount) charCount.textContent = "0 / — chars";
            if (formatHint) formatHint.textContent = "Select a platform to see its ID requirements.";
            updatePlatformCards();
            if (receiptInput) receiptInput.value = "";
            updateSubmitState();
            if (receiptName) receiptName.textContent = "No receipt selected.";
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
